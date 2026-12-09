import { handle } from "@/lib/api";
import { createRoom } from "@/lib/room";

export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json();
    return createRoom(body.game, body.name);
  });
}
