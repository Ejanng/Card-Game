import { handle, normCode } from "@/lib/api";
import { roomAction } from "@/lib/room";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handle(async () => {
    const body = await req.json();
    return roomAction(normCode(code), String(body.token ?? ""), body.action);
  });
}
