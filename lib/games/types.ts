export interface Player {
  id: string; // public id, safe to show to others
  token: string; // secret, only the owner knows it
  name: string;
  chips: number;
  joinedAt: number;
}

export interface ChatMsg {
  id: number;
  from: string | null; // null = system message
  name: string;
  text: string;
  t: number;
}

export type GameType = "tongits" | "pusoy" | "blackjack";

export interface Room {
  code: string;
  game: GameType;
  hostId: string;
  players: Player[];
  state: any | null; // null while in the lobby
  version: number;
  chat: ChatMsg[];
  chatSeq: number;
  createdAt: number;
}

export interface GameDef {
  title: string;
  minPlayers: number;
  maxPlayers: number;
  /** Start a new round, using room.players and the previous round's state. */
  newRound(room: Room): any;
  act(room: Room, playerId: string, action: any): void;
  view(room: Room, playerId: string): any;
  /** True when the current round has finished and a new one may start. */
  isOver(state: any): boolean;
  /** A player was removed from the room. */
  onLeave(room: Room, playerId: string): void;
}

export function nameOf(room: Room, id: string): string {
  return room.players.find((p) => p.id === id)?.name ?? "(left)";
}

export function playerOf(room: Room, id: string): Player | undefined {
  return room.players.find((p) => p.id === id);
}

/** Add chips to a player (negative to take). Players who left are ignored. */
export function addChips(room: Room, id: string, amount: number) {
  const p = playerOf(room, id);
  if (p) p.chips += amount;
}
