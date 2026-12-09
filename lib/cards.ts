// Cards are two-character strings: rank + suit, e.g. "AS", "TH", "3C".
// Ranks: A 2 3 4 5 6 7 8 9 T J Q K   Suits: C S H D
export type Card = string;
export const RANKS = "A23456789TJQK";
export const SUITS = "CSHD";

export function rankOf(c: Card): string {
  return c[0];
}
export function suitOf(c: Card): string {
  return c[1];
}
/** 1 (Ace) .. 13 (King) */
export function rankNum(c: Card): number {
  return RANKS.indexOf(c[0]) + 1;
}

export function newDeck(decks = 1): Card[] {
  const out: Card[] = [];
  for (let d = 0; d < decks; d++)
    for (const s of SUITS) for (const r of RANKS) out.push(r + s);
  return out;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Remove the given cards from a hand. Throws if any is missing. */
export function removeCards(hand: Card[], cards: Card[]): Card[] {
  const h = hand.slice();
  for (const c of cards) {
    const i = h.indexOf(c);
    if (i < 0) throw new GameError("You don't have that card.");
    h.splice(i, 1);
  }
  return h;
}

export function hasAll(hand: Card[], cards: Card[]): boolean {
  try {
    removeCards(hand, cards);
    return true;
  } catch {
    return false;
  }
}

export class GameError extends Error {}

export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new GameError(msg);
}
