import { handle, normCode, ok } from "@/lib/api";
import { getRoomView } from "@/lib/room";
import { loadVersion } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const since = Number(url.searchParams.get("v") ?? 0);
  // Polling shortcut: if nothing changed since the client's version, send a tiny reply.
  if (since) {
    const v = await loadVersion(normCode(code));
    if (v !== null && v === since) return ok({ unchanged: true });
  }
  return handle(() => getRoomView(normCode(code), token));
}
