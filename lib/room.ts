import { GameError, assert } from "./cards";
import { blackjack } from "./games/blackjack";
import { pusoy } from "./games/pusoy";
import { tongits } from "./games/tongits";
import { GameDef, GameType, Room } from "./games/types";
import { createRoomIfAbsent, loadRoom, saveRoom, withRoomLock } from "./store";

export const GAMES: Record<GameType, GameDef> = { tongits, pusoy, blackjack };
export const START_CHIPS = 1000;
export const MAX_ROOM_PLAYERS = 8;

function randomId(len: number, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => alphabet[n % alphabet.length]).join("");
}

function cleanName(name: unknown) {
  const n = String(name ?? "").trim().replace(/\s+/g, " ").slice(0, 20);
  assert(n.length > 0, "Enter a name.");
  return n;
}

function sysMsg(room: Room, text: string) {
  room.chat.push({ id: ++room.chatSeq, from: null, name: "", text, t: Date.now() });
  room.chat = room.chat.slice(-60);
}

export async function createRoom(game: GameType, name: unknown) {
  assert(game in GAMES, "Pick a game.");
  const playerName = cleanName(name);
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomId(4, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
    const player = { id: randomId(8), token: randomId(24), name: playerName, chips: START_CHIPS, joinedAt: Date.now() };
    const room: Room = {
      code,
      game,
      hostId: player.id,
      players: [player],
      state: null,
      version: 1,
      chat: [],
      chatSeq: 0,
      createdAt: Date.now(),
    };
    sysMsg(room, `${playerName} created the room.`);
    if (game === "blackjack") room.state = blackjack.newRound(room); // blackjack has no lobby
    if (await createRoomIfAbsent(room)) return { code, token: player.token, playerId: player.id };
  }
  throw new GameError("Couldn't create a room, try again.");
}

export async function joinRoom(code: string, name: unknown, token?: string) {
  return withRoomLock(code, async () => {
    const room = await loadRoom(code);
    assert(room, "Room not found. Check the code.");
    const existing = token ? room.players.find((p) => p.token === token) : undefined;
    if (existing) return { code, token: existing.token, playerId: existing.id };
    const playerName = cleanName(name);
    assert(room.players.length < MAX_ROOM_PLAYERS, "The room is full.");
    assert(!room.players.some((p) => p.name.toLowerCase() === playerName.toLowerCase()), "That name is taken in this room.");
    const player = { id: randomId(8), token: randomId(24), name: playerName, chips: START_CHIPS, joinedAt: Date.now() };
    room.players.push(player);
    sysMsg(room, `${playerName} joined.`);
    room.version++;
    await saveRoom(room);
    return { code, token: player.token, playerId: player.id };
  });
}

export function viewFor(room: Room, token: string) {
  const me = room.players.find((p) => p.token === token);
  assert(me, "You're not in this room.");
  const def = GAMES[room.game];
  return {
    code: room.code,
    game: room.game,
    title: def.title,
    minPlayers: def.minPlayers,
    maxPlayers: def.maxPlayers,
    hostId: room.hostId,
    me: me.id,
    version: room.version,
    players: room.players.map((p) => ({ id: p.id, name: p.name, chips: p.chips })),
    chat: room.chat.slice(-40),
    state: room.state ? def.view(room, me.id) : null,
    roundOver: room.state ? def.isOver(room.state) : true,
  };
}

export async function roomAction(code: string, token: string, action: any) {
  return withRoomLock(code, async () => {
    const room = await loadRoom(code);
    assert(room, "Room not found.");
    const me = room.players.find((p) => p.token === token);
    assert(me, "You're not in this room.");
    const def = GAMES[room.game];
    const isHost = me.id === room.hostId;

    switch (action?.type) {
      case "chat": {
        const text = String(action.text ?? "").trim().slice(0, 200);
        assert(text, "Empty message.");
        room.chat.push({ id: ++room.chatSeq, from: me.id, name: me.name, text, t: Date.now() });
        room.chat = room.chat.slice(-60);
        break;
      }
      case "start": {
        assert(isHost, "Only the host can start.");
        assert(!room.state || def.isOver(room.state), "A round is in progress.");
        assert(room.players.length >= def.minPlayers, `Need at least ${def.minPlayers} players.`);
        room.state = def.newRound(room);
        break;
      }
      case "next": {
        // Anyone may start the next round once the current one is over (handy if the host is away).
        assert(room.state && def.isOver(room.state), "The round isn't over yet.");
        assert(room.players.length >= def.minPlayers, `Need at least ${def.minPlayers} players.`);
        room.state = def.newRound(room);
        break;
      }
      case "rebuy": {
        assert(me.chips < 100, "You can reset your chips when you're under 100.");
        assert(!room.state || def.isOver(room.state) || room.game === "blackjack", "Wait for the round to end.");
        me.chips = START_CHIPS;
        sysMsg(room, `${me.name} reset their chips to ${START_CHIPS}.`);
        break;
      }
      case "kick":
      case "leave": {
        const targetId = action.type === "leave" ? me.id : String(action.playerId);
        if (action.type === "kick") assert(isHost && targetId !== me.id, "Only the host can remove players.");
        const target = room.players.find((p) => p.id === targetId);
        assert(target, "Player not found.");
        const hadRound = !!room.state && !def.isOver(room.state);
        if (room.state) def.onLeave(room, targetId);
        room.players = room.players.filter((p) => p.id !== targetId);
        sysMsg(room, `${target.name} ${action.type === "kick" ? "was removed" : "left"}.`);
        if (hadRound && room.state === null) sysMsg(room, "The round was cancelled.");
        if (room.state === null && room.game === "blackjack") room.state = blackjack.newRound(room);
        if (room.hostId === targetId && room.players[0]) {
          room.hostId = room.players[0].id;
          sysMsg(room, `${room.players[0].name} is now the host.`);
        }
        break;
      }
      default: {
        assert(room.state, "The game hasn't started.");
        def.act(room, me.id, action);
      }
    }
    room.version++;
    await saveRoom(room);
    return action?.type === "leave" ? { left: true } : viewFor(room, token);
  });
}

export async function getRoomView(code: string, token: string) {
  const room = await loadRoom(code);
  assert(room, "Room not found.");
  return viewFor(room, token);
}
