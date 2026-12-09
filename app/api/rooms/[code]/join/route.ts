import { handle, normCode } from "@/lib/api";
import { joinRoom } from "@/lib/room";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handle(async () => {
    const body = await req.json();
    return joinRoom(normCode(code), body.name, body.token);
  });
}
