import { Card, GameError, assert, hasAll, newDeck, rankOf, removeCards, shuffle, suitOf } from "../cards";
import { GameDef, Room, addChips, nameOf } from "./types";

/*
 Pusoy Dos rules used here:
 - 2–4 players, 13 cards each. Rank order 3 < 4 < ... < K < A < 2.
   Suit order ♣ < ♠ < ♥ < ♦.
 - First round: the player with the 3♣ (or the lowest card dealt) leads and must play it.
   Later rounds: the last winner leads with anything.
 - Play a combo of the same size that beats the one on the table, or pass.
   Passing doesn't lock you out of the trick. When everyone else passes,
   the last player to play leads anything.
 - Combos: single, pair, triple, and 5-card hands:
   straight < flush < full house < four of a kind (+1) < straight flush.
   Straights follow the rank order above, so J-Q-K-A-2 is the highest. No wrap-around.
 - The first player out of cards wins. Each other player pays 10 chips per
   card left, doubled if they never played a card.
*/

export const CHIPS_PER_CARD = 10;
const ORDER = "3456789TJQKA2";
const SUIT_ORDER = "CSHD";

export function pRank(c: Card) {
  return ORDER.indexOf(rankOf(c));
}
export function pValue(c: Card) {
  return pRank(c) * 4 + SUIT_ORDER.indexOf(suitOf(c));
}
export function pSort(cards: Card[]) {
  return cards.slice().sort((a, b) => pValue(a) - pValue(b));
}

export type ComboKind = "single" | "pair" | "triple" | "straight" | "flush" | "fullhouse" | "quads" | "straightflush";
export interface Combo {
  kind: ComboKind;
  size: number;
  tier: number; // only for 5-card hands
  key: number[]; // compared lexicographically
}

const FIVE_TIER: Record<string, number> = { straight: 1, flush: 2, fullhouse: 3, quads: 4, straightflush: 5 };

export function classify(cards: Card[]): Combo | null {
  const cs = pSort(cards);
  const n = cs.length;
  const ranks = cs.map(pRank);
  const allSameRank = ranks.every((r) => r === ranks[0]);
  const top = pValue(cs[n - 1]);
  if (n === 1) return { kind: "single", size: 1, tier: 0, key: [top] };
  if (n === 2 && allSameRank) return { kind: "pair", size: 2, tier: 0, key: [top] };
  if (n === 3 && allSameRank) return { kind: "triple", size: 3, tier: 0, key: [ranks[0]] };
  if (n !== 5) return null;

  const flush = cs.every((c) => suitOf(c) === suitOf(cs[0]));
  const straight = ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1);
  const counts: Record<number, number> = {};
  for (const r of ranks) counts[r] = (counts[r] ?? 0) + 1;
  const groups = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  let kind: ComboKind | null = null;
  let key: number[] = [];
  if (straight && flush) (kind = "straightflush"), (key = [top]);
  else if (groups[0][1] === 4) (kind = "quads"), (key = [Number(groups[0][0])]);
  else if (groups[0][1] === 3 && groups[1][1] === 2) (kind = "fullhouse"), (key = [Number(groups[0][0])]);
  else if (flush) (kind = "flush"), (key = [...ranks].reverse().concat(top));
  else if (straight) (kind = "straight"), (key = [top]);
  if (!kind) return null;
  return { kind, size: 5, tier: FIVE_TIER[kind], key };
}

export function beats(a: Combo, b: Combo): boolean {
  if (a.size !== b.size) return false;
  if (a.tier !== b.tier) return a.tier > b.tier;
  for (let i = 0; i < Math.max(a.key.length, b.key.length); i++) {
    const x = a.key[i] ?? -1;
    const y = b.key[i] ?? -1;
    if (x !== y) return x > y;
  }
  return false;
}

export interface PState {
  seats: string[];
  hands: Record<string, Card[]>;
  played: Record<string, boolean>;
  turn: number;
  table: { cards: Card[]; combo: Combo; by: string } | null;
  mustInclude: Card | null;
  phase: "play" | "over";
  result: { winner: string; left: Record<string, number>; payouts: Record<string, number>; hands: Record<string, Card[]> } | null;
  log: string[];
  passed: string[]; // who passed on the current table
}

function cur(s: PState) {
  return s.seats[s.turn];
}

function next(s: PState) {
  s.turn = (s.turn + 1) % s.seats.length;
  if (s.table && cur(s) === s.table.by) {
    s.table = null; // everyone passed: leader plays anything
    s.passed = [];
  }
}

export const pusoy: GameDef = {
  title: "Pusoy Dos",
  minPlayers: 2,
  maxPlayers: 4,

  newRound(room: Room) {
    const prev = room.state as PState | null;
    const seats = room.players.slice(0, 4).map((p) => p.id);
    const deck = shuffle(newDeck());
    const hands: Record<string, Card[]> = {};
    for (const id of seats) hands[id] = pSort(deck.splice(0, 13));
    let turn: number;
    let mustInclude: Card | null = null;
    const log: string[] = [];
    if (prev?.result && seats.includes(prev.result.winner)) {
      turn = seats.indexOf(prev.result.winner);
      log.push(`${nameOf(room, seats[turn])} won last round and leads.`);
    } else {
      let low = seats[0];
      for (const id of seats) if (pValue(hands[id][0]) < pValue(hands[low][0])) low = id;
      turn = seats.indexOf(low);
      mustInclude = hands[low][0];
      log.push(`${nameOf(room, low)} has the lowest card and leads.`);
    }
    const played: Record<string, boolean> = {};
    for (const id of seats) played[id] = false;
    return { seats, hands, played, turn, table: null, mustInclude, phase: "play", result: null, log, passed: [] } as PState;
  },

  isOver: (s: PState) => s.phase === "over",

  act(room, pid, a) {
    const s = room.state as PState;
    assert(s.phase === "play", "The round is over.");
    assert(cur(s) === pid, "It's not your turn.");
    const name = nameOf(room, pid);

    if (a.type === "pass") {
      assert(s.table, "You're leading. Play something.");
      s.passed.push(pid);
      s.log.push(`${name} passed.`);
      next(s);
      return;
    }
    if (a.type === "play") {
      const cards: Card[] = a.cards ?? [];
      assert(cards.length > 0, "Select cards to play.");
      assert(new Set(cards).size === cards.length, "Duplicate cards.");
      assert(hasAll(s.hands[pid], cards), "You don't have those cards.");
      const combo = classify(cards);
      assert(combo, "That's not a valid combination.");
      if (s.mustInclude) assert(cards.includes(s.mustInclude), "Your first play must include the lowest card.");
      if (s.table) {
        assert(combo.size === s.table.combo.size, `You must play ${s.table.combo.size} card(s).`);
        assert(beats(combo, s.table.combo), "That doesn't beat the cards on the table.");
      }
      s.hands[pid] = removeCards(s.hands[pid], cards);
      s.played[pid] = true;
      s.mustInclude = null;
      s.table = { cards: pSort(cards), combo, by: pid };
      s.passed = [];
      s.log.push(`${name} played ${combo.kind === "fullhouse" ? "a full house" : combo.kind === "straightflush" ? "a straight flush" : "a " + combo.kind}.`);
      if (s.hands[pid].length === 0) {
        const left: Record<string, number> = {};
        const payouts: Record<string, number> = {};
        for (const id of s.seats) {
          left[id] = s.hands[id].length;
          payouts[id] = 0;
        }
        for (const id of s.seats) {
          if (id === pid) continue;
          const pay = left[id] * CHIPS_PER_CARD * (s.played[id] ? 1 : 2);
          payouts[id] -= pay;
          payouts[pid] += pay;
        }
        for (const id of s.seats) addChips(room, id, payouts[id]);
        s.result = { winner: pid, left, payouts, hands: { ...s.hands } };
        s.phase = "over";
        s.log.push(`${name} is out of cards and wins!`);
        return;
      }
      next(s);
      return;
    }
    throw new GameError("Unknown action.");
  },

  view(room, pid) {
    const s = room.state as PState;
    return {
      seats: s.seats.map((id) => ({ id, cardCount: s.hands[id].length, passed: s.passed.includes(id) })),
      hand: s.seats.includes(pid) ? s.hands[pid] : null,
      turn: cur(s),
      table: s.table,
      mustInclude: s.mustInclude,
      phase: s.phase,
      result: s.result,
      log: s.log.slice(-12),
    };
  },

  onLeave(room, pid) {
    const s = room.state as PState;
    if (s.phase !== "over" && s.seats.includes(pid)) room.state = null;
  },
};
