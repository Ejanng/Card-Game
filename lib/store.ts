import { Redis } from "@upstash/redis";
import type { Room } from "./games/types";

const TTL_SECONDS = 60 * 60 * 24; // rooms expire after a day without activity

// Vercel's Upstash integration sets KV_REST_API_*; a direct Upstash setup uses UPSTASH_REDIS_REST_*.
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;

export const storageMode = redis ? "redis" : "memory";

// In-memory fallback for local development only. On Vercel each server instance
// has its own memory, so a database is required there.
const g = globalThis as any;
const mem: Map<string, { v: string; exp: number }> = (g.__cardMem ??= new Map());

async function rawGet(key: string): Promise<string | null> {
  if (redis) {
    const v = await redis.get<string>(key);
    return v == null ? null : typeof v === "string" ? v : JSON.stringify(v);
  }
  const e = mem.get(key);
  if (!e || e.exp < Date.now()) return null;
  return e.v;
}

async function rawSet(key: string, v: string, ttl: number, nx = false): Promise<boolean> {
  if (redis) {
    const r = nx ? await redis.set(key, v, { ex: ttl, nx: true }) : await redis.set(key, v, { ex: ttl });
    return r === "OK";
  }
  const e = mem.get(key);
  if (nx && e && e.exp >= Date.now()) return false;
  mem.set(key, { v, exp: Date.now() + ttl * 1000 });
  return true;
}

async function rawDel(key: string) {
  if (redis) await redis.del(key);
  else mem.delete(key);
}

export async function loadRoom(code: string): Promise<Room | null> {
  const v = await rawGet(`room:${code}`);
  return v ? (JSON.parse(v) as Room) : null;
}

export async function saveRoom(room: Room) {
  await rawSet(`room:${room.code}`, JSON.stringify(room), TTL_SECONDS);
  await rawSet(`ver:${room.code}`, String(room.version), TTL_SECONDS);
}

/** Cheap check used by polling: just the room's version number. */
export async function loadVersion(code: string): Promise<number | null> {
  const v = await rawGet(`ver:${code}`);
  return v == null ? null : Number(v);
}

export async function createRoomIfAbsent(room: Room): Promise<boolean> {
  const ok = await rawSet(`room:${room.code}`, JSON.stringify(room), TTL_SECONDS, true);
  if (ok) await rawSet(`ver:${room.code}`, String(room.version), TTL_SECONDS);
  return ok;
}

/** Run `fn` while holding a short lock on the room, so simultaneous moves don't overwrite each other. */
export async function withRoomLock<T>(code: string, fn: () => Promise<T>): Promise<T> {
  const key = `lock:${code}`;
  for (let i = 0; i < 60; i++) {
    if (await rawSet(key, "1", 5, true)) {
      try {
        return await fn();
      } finally {
        await rawDel(key);
      }
    }
    await new Promise((r) => setTimeout(r, 50 + Math.random() * 50));
  }
  throw new Error("The table is busy, try again.");
}
