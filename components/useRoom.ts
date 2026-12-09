"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type RoomView = {
  code: string;
  game: "tongits" | "pusoy" | "blackjack";
  title: string;
  minPlayers: number;
  maxPlayers: number;
  hostId: string;
  me: string;
  version: number;
  players: { id: string; name: string; chips: number }[];
  chat: { id: number; from: string | null; name: string; text: string; t: number }[];
  state: any;
  roundOver: boolean;
};

export function tokenKey(code: string) {
  return `cardnight:token:${code}`;
}

export function useRoom(code: string, token: string | null) {
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const versionRef = useRef(0);

  const apply = useCallback((v: RoomView) => {
    if (v.version >= versionRef.current) {
      versionRef.current = v.version;
      setView(v);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (stop) return;
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch(`/api/rooms/${code}?token=${encodeURIComponent(token)}&v=${versionRef.current}`, { cache: "no-store" });
          const data = await r.json();
          if (!r.ok) {
            if (r.status === 400) setFatal(data.error);
          } else if (!data.unchanged) apply(data);
        } catch {
          /* network blip, try again */
        }
      }
      timer = setTimeout(poll, 1200);
    };
    poll();
    const onVis = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        poll();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [code, token, apply]);

  const act = useCallback(
    async (action: any): Promise<boolean> => {
      if (!token) return false;
      setBusy(true);
      setError(null);
      try {
        const r = await fetch(`/api/rooms/${code}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, action }),
        });
        const data = await r.json();
        if (!r.ok) {
          setError(data.error ?? "Something went wrong.");
          return false;
        }
        if (data.left) return true;
        apply(data);
        return true;
      } catch {
        setError("Network error. Try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [code, token, apply]
  );

  return { view, error, setError, fatal, busy, act };
}

export function useNames(view: RoomView | null) {
  return (id: string) => view?.players.find((p) => p.id === id)?.name ?? "(left)";
}
