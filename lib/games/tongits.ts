import {
  Card,
  GameError,
  assert,
  hasAll,
  newDeck,
  rankNum,
  rankOf,
  removeCards,
  shuffle,
  suitOf,
} from "../cards";
import { GameDef, Room, addChips, nameOf } from "./types";

/*
 Tong-its rules used here (common Filipino rules):
 - 2 or 3 players, one 52-card deck. Dealer gets 13 cards, others 12. Rest is the stock.
 - Dealer starts and skips the draw on their first turn.
 - On your turn: draw from the stock OR take the top discard (only if you
   immediately lay it down in a meld with cards from your hand).
   Then you may lay down melds and lay off cards onto any exposed meld (sapaw),
   then you must discard one card.
 - Melds: 3–4 cards of the same rank, or 3+ cards in a row of the same suit (Ace is low only).
 - Tongits: empty your hand -> you win immediately.
 - Draw ("Laban"): at the start of your turn, before drawing, if you have an exposed
   meld and nobody laid off onto your melds since your last turn, you can call a draw.
   Other players may fight back only if they dropped a meld or hold a hidden meld
   (4 of a kind, or a straight flush of 5+); everyone else must fold.
   Lowest hand points wins. The caller loses ties.
 - Stock runs out: after the last stock card is drawn and the player discards,
   lowest hand points wins. Players with no exposed meld ("burned") cannot win this way.
 - Card points: A=1, 2–10 face value, J/Q/K=10. Cards that form melds in your hand
   (best arrangement) don't count.
 - Chips: each loser pays the base bet. Tongits doubles it. A burned loser pays
   one extra base. A player who fights a draw and loses pays one extra base.
*/

export const BASE_BET = 10;

export interface TMeld {
  id: number;
  owner: string;
  cards: Card[];
}

export interface TResult {
  winner: string;
  how: "tongits" | "draw" | "stock";
  points: Record<string, number>;
  payouts: Record<string, number>;
  hands: Record<string, Card[]>;
  burned: string[];
  fighters: string[];
}

export interface TState {
  seats: string[];
  hands: Record<string, Card[]>;
  stock: Card[];
  discard: Card[];
  melds: TMeld[];
  meldSeq: number;
  turn: number;
  dealer: number;
  phase: "draw" | "play" | "challenge" | "over";
  firstTurn: boolean;
  sapawBlocked: Record<string, boolean>;
  challenge: { caller: string; responses: Record<string, "fight" | "fold" | null> } | null;
  lastDrawer: string | null;
  result: TResult | null;
  log: string[];
}

export function cardPoints(c: Card): number {
  const n = rankNum(c);
  return n >= 10 ? 10 : n;
}

export function rawPoints(hand: Card[]): number {
  return hand.reduce((s, c) => s + cardPoints(c), 0);
}

/** All melds that can be made from cards in this hand (sets of 3–4, same-suit runs of 3+). */
export function possibleMelds(hand: Card[]): Card[][] {
  const out: Card[][] = [];
  for (const r of "A23456789TJQK") {
    const same = hand.filter((c) => rankOf(c) === r);
    if (same.length === 3) out.push(same);
    if (same.length === 4) {
      out.push(same);
      for (let skip = 0; skip < 4; skip++) out.push(same.filter((_, i) => i !== skip));
    }
  }
  for (const suit of "CSHD") {
    const cards = hand.filter((c) => suitOf(c) === suit).sort((a, b) => rankNum(a) - rankNum(b));
    for (let i = 0; i < cards.length; i++)
      for (let j = i + 2; j < cards.length; j++) {
        const seg = cards.slice(i, j + 1);
        if (isRun(seg)) out.push(seg);
        else break;
      }
  }
  return out;
}

/** The arrangement of melds in a hand that leaves the fewest points unmatched. */
export function bestMelds(hand: Card[]): Card[][] {
  const idx = new Map(hand.map((c, i) => [c, i]));
  const cands = possibleMelds(hand).map((m) => ({ m, mask: m.reduce((x, c) => x | (1 << idx.get(c)!), 0), pts: rawPoints(m) }));
  const memo = new Map<number, { pts: number; pick: number[] }>();
  const solve = (free: number): { pts: number; pick: number[] } => {
    if (free === 0) return { pts: 0, pick: [] };
    const hit = memo.get(free);
    if (hit) return hit;
    const low = free & -free;
    let best = solve(free & ~low); // lowest card stays unmatched
    for (let k = 0; k < cands.length; k++) {
      const c = cands[k];
      if ((c.mask & low) && (c.mask & free) === c.mask) {
        const r = solve(free & ~c.mask);
        if (r.pts + c.pts > best.pts) best = { pts: r.pts + c.pts, pick: [k, ...r.pick] };
      }
    }
    memo.set(free, best);
    return best;
  };
  return solve((1 << hand.length) - 1).pick.map((k) => cands[k].m);
}

/** Points that count against you: cards not part of any meld in your hand. */
export function handPoints(hand: Card[]): number {
  return rawPoints(hand) - rawPoints(bestMelds(hand).flat());
}

export function isSet(cards: Card[]): boolean {
  return cards.length >= 3 && cards.length <= 4 && cards.every((c) => rankOf(c) === rankOf(cards[0]));
}

export function isRun(cards: Card[]): boolean {
  if (cards.length < 3) return false;
  if (!cards.every((c) => suitOf(c) === suitOf(cards[0]))) return false;
  const nums = cards.map(rankNum).sort((a, b) => a - b);
  for (let i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) return false;
  return true;
}

export function isMeld(cards: Card[]): boolean {
  return isSet(cards) || isRun(cards);
}

/** A concealed meld strong enough to fight back with: 4 of a kind, or a 5+ card straight flush. */
export function hasHiddenMeld(hand: Card[]): boolean {
  const byRank: Record<string, number> = {};
  for (const c of hand) byRank[rankOf(c)] = (byRank[rankOf(c)] ?? 0) + 1;
  if (Object.values(byRank).some((n) => n >= 4)) return true;
  for (const suit of "CSHD") {
    const nums = new Set(hand.filter((c) => suitOf(c) === suit).map(rankNum));
    let run = 0;
    for (let n = 1; n <= 13; n++) {
      run = nums.has(n) ? run + 1 : 0;
      if (run >= 5) return true;
    }
  }
  return false;
}

export function canFightBack(s: TState, id: string): boolean {
  return hasMeld(s, id) || hasHiddenMeld(s.hands[id]);
}

export function sortMeld(cards: Card[]): Card[] {
  return cards.slice().sort((a, b) => rankNum(a) - rankNum(b) || "CSHD".indexOf(suitOf(a)) - "CSHD".indexOf(suitOf(b)));
}

function hasMeld(s: TState, id: string) {
  return s.melds.some((m) => m.owner === id);
}

function cur(s: TState) {
  return s.seats[s.turn];
}

function deal(seats: string[], dealer: number): TState {
  const deck = shuffle(newDeck());
  const hands: Record<string, Card[]> = {};
  seats.forEach((id, i) => {
    hands[id] = deck.splice(0, i === dealer ? 13 : 12);
  });
  return {
    seats,
    hands,
    stock: deck,
    discard: [],
    melds: [],
    meldSeq: 1,
    turn: dealer,
    dealer,
    phase: "play",
    firstTurn: true,
    sapawBlocked: {},
    challenge: null,
    lastDrawer: null,
    result: null,
    log: [],
  };
}

function finish(room: Room, s: TState, winner: string, how: TResult["how"], fighters: string[] = []) {
  const points: Record<string, number> = {};
  const payouts: Record<string, number> = {};
  const burned: string[] = [];
  for (const id of s.seats) {
    points[id] = handPoints(s.hands[id]);
    payouts[id] = 0;
    if (!hasMeld(s, id)) burned.push(id);
  }
  for (const id of s.seats) {
    if (id === winner) continue;
    let pay = BASE_BET * (how === "tongits" ? 2 : 1);
    if (burned.includes(id)) pay += BASE_BET;
    if (how === "draw" && fighters.includes(id)) pay += BASE_BET;
    payouts[id] -= pay;
    payouts[winner] += pay;
  }
  for (const id of s.seats) addChips(room, id, payouts[id]);
  s.result = { winner, how, points, payouts, hands: { ...s.hands }, burned, fighters };
  s.phase = "over";
  const label = how === "tongits" ? "TONGITS!" : how === "draw" ? "won the draw" : "won when the stock ran out";
  s.log.push(`${nameOf(room, winner)} ${label}`);
}

function lowest(s: TState, candidates: string[], loseTies: string | null): string {
  // Order candidates by turn order starting after `loseTies`, with `loseTies` last.
  const start = loseTies ? s.seats.indexOf(loseTies) : s.turn;
  const order: string[] = [];
  for (let i = 1; i <= s.seats.length; i++) {
    const id = s.seats[(start + i) % s.seats.length];
    if (candidates.includes(id)) order.push(id);
  }
  let best = order[0];
  for (const id of order) if (handPoints(s.hands[id]) < handPoints(s.hands[best])) best = id;
  return best;
}

function endTurn(room: Room, s: TState) {
  const me = cur(s);
  s.sapawBlocked[me] = false;
  if (s.stock.length === 0) {
    const meldOwners = s.seats.filter((id) => hasMeld(s, id));
    const candidates = meldOwners.length ? meldOwners : s.seats;
    finish(room, s, lowest(s, candidates, s.lastDrawer), "stock");
    return;
  }
  s.turn = (s.turn + 1) % s.seats.length;
  s.phase = "draw";
  s.firstTurn = false;
}

function checkTongits(room: Room, s: TState): boolean {
  const me = cur(s);
  if (s.hands[me].length === 0) {
    finish(room, s, me, "tongits");
    return true;
  }
  return false;
}

function resolveChallenge(room: Room, s: TState) {
  const ch = s.challenge!;
  if (Object.values(ch.responses).some((r) => r === null)) return;
  const fighters = Object.keys(ch.responses).filter((id) => ch.responses[id] === "fight");
  s.challenge = null;
  if (fighters.length === 0) {
    finish(room, s, ch.caller, "draw", []);
    return;
  }
  const winner = lowest(s, [ch.caller, ...fighters], ch.caller);
  finish(room, s, winner, "draw", fighters);
}

export const tongits: GameDef = {
  title: "Tong-its",
  minPlayers: 2,
  maxPlayers: 3,

  newRound(room) {
    const prev = room.state as TState | null;
    const ids = room.players.slice(0, 3).map((p) => p.id);
    let dealer = 0;
    if (prev?.result && ids.includes(prev.result.winner)) dealer = ids.indexOf(prev.result.winner);
    const s = deal(ids, dealer);
    s.log.push(`${nameOf(room, ids[dealer])} deals and goes first.`);
    return s;
  },

  isOver: (s: TState) => s.phase === "over",

  act(room, pid, a) {
    const s = room.state as TState;
    if (s.phase === "over") throw new GameError("The round is over.");

    if (a.type === "respond") {
      assert(s.phase === "challenge" && s.challenge, "Nobody called a draw.");
      assert(pid in s.challenge.responses, "You are not in this draw.");
      assert(s.challenge.responses[pid] === null, "You already answered.");
      assert(a.choice === "fight" || a.choice === "fold", "Choose fight or fold.");
      s.challenge.responses[pid] = a.choice;
      s.log.push(`${nameOf(room, pid)} ${a.choice === "fight" ? "fights back!" : "folds."}`);
      resolveChallenge(room, s);
      return;
    }

    assert(cur(s) === pid, "It's not your turn.");
    const hand = s.hands[pid];
    const name = nameOf(room, pid);

    switch (a.type) {
      case "draw": {
        assert(s.phase === "draw", "You already drew this turn.");
        assert(s.stock.length > 0, "The stock is empty.");
        hand.push(s.stock.shift()!);
        s.lastDrawer = pid;
        s.phase = "play";
        s.log.push(`${name} drew from the stock.`);
        return;
      }
      case "takeDiscard": {
        assert(s.phase === "draw", "You already drew this turn.");
        assert(s.discard.length > 0, "The discard pile is empty.");
        const top = s.discard[s.discard.length - 1];
        if (a.meldId != null) {
          // Take the discard and sapaw it straight onto a dropped meld.
          const m = s.melds.find((x) => x.id === a.meldId);
          assert(m, "Pick a meld on the table.");
          assert(isMeld([...m.cards, top]), "The discard doesn't fit that meld.");
          s.discard.pop();
          m.cards = sortMeld([...m.cards, top]);
          if (m.owner !== pid) s.sapawBlocked[m.owner] = true;
          s.phase = "play";
          s.log.push(`${name} took the discard and did sapaw on ${m.owner === pid ? "their own" : nameOf(room, m.owner) + "'s"} meld.`);
          return;
        }
        const cards: Card[] = a.cards ?? [];
        assert(cards.length >= 2, "Pick at least 2 cards from your hand to meld with the discard.");
        assert(hasAll(hand, cards), "You don't have those cards.");
        const meld = [...cards, top];
        assert(isMeld(meld), "That's not a valid meld with the discard.");
        s.discard.pop();
        s.hands[pid] = removeCards(hand, cards);
        s.melds.push({ id: s.meldSeq++, owner: pid, cards: sortMeld(meld) });
        s.phase = "play";
        s.log.push(`${name} took the discard and dropped a meld.`);
        checkTongits(room, s);
        return;
      }
      case "callDraw": {
        assert(s.phase === "draw", "You can only call a draw before drawing.");
        assert(!s.firstTurn, "You can't call a draw on the first turn.");
        assert(hasMeld(s, pid), "You need to drop a meld before you can fight.");
        assert(!s.sapawBlocked[pid], "Someone did sapaw on your meld. You can't fight this turn.");
        const responses: Record<string, "fight" | "fold" | null> = {};
        for (const id of s.seats) if (id !== pid) responses[id] = canFightBack(s, id) ? null : "fold";
        s.challenge = { caller: pid, responses };
        s.phase = "challenge";
        s.log.push(`${name} called a FIGHT (draw)!`);
        for (const id of Object.keys(responses))
          if (responses[id] === "fold") s.log.push(`${nameOf(room, id)} has no dropped or hidden meld and must fold.`);
        resolveChallenge(room, s);
        return;
      }
      case "meld": {
        assert(s.phase === "play", "Draw a card first.");
        const cards: Card[] = a.cards ?? [];
        assert(hasAll(hand, cards), "You don't have those cards.");
        assert(isMeld(cards), "That's not a valid meld.");
        s.hands[pid] = removeCards(hand, cards);
        s.melds.push({ id: s.meldSeq++, owner: pid, cards: sortMeld(cards) });
        s.log.push(`${name} laid down a meld.`);
        checkTongits(room, s);
        return;
      }
      case "layoff": {
        assert(s.phase === "play", "Draw a card first.");
        const cards: Card[] = a.cards ?? [];
        assert(cards.length > 0, "Select cards to lay off.");
        assert(hasAll(hand, cards), "You don't have those cards.");
        const m = s.melds.find((x) => x.id === a.meldId);
        assert(m, "Pick a meld on the table.");
        const combined = [...m.cards, ...cards];
        assert(isMeld(combined), "Those cards don't fit that meld.");
        s.hands[pid] = removeCards(hand, cards);
        m.cards = sortMeld(combined);
        if (m.owner !== pid) s.sapawBlocked[m.owner] = true;
        s.log.push(`${name} laid off (sapaw) onto ${m.owner === pid ? "their own" : nameOf(room, m.owner) + "'s"} meld.`);
        checkTongits(room, s);
        return;
      }
      case "discard": {
        assert(s.phase === "play", "Draw a card first.");
        assert(typeof a.card === "string" && hand.includes(a.card), "Pick one card to discard.");
        s.hands[pid] = removeCards(hand, [a.card]);
        s.discard.push(a.card);
        s.log.push(`${name} discarded.`);
        if (checkTongits(room, s)) return;
        endTurn(room, s);
        return;
      }
    }
    throw new GameError("Unknown action.");
  },

  view(room, pid) {
    const s = room.state as TState;
    const me = s.seats.includes(pid) ? pid : null;
    return {
      seats: s.seats.map((id) => ({
        id,
        cardCount: s.hands[id].length,
        hasMeld: hasMeld(s, id),
        sapawBlocked: !!s.sapawBlocked[id],
      })),
      hand: me ? s.hands[me] : null,
      handPoints: me ? handPoints(s.hands[me]) : null,
      hiddenMeld: me ? hasHiddenMeld(s.hands[me]) : false,
      stockCount: s.stock.length,
      discard: s.discard.slice(-6),
      discardCount: s.discard.length,
      melds: s.melds,
      turn: cur(s),
      dealer: s.seats[s.dealer],
      phase: s.phase,
      firstTurn: s.firstTurn,
      challenge: s.challenge,
      result: s.result,
      log: s.log.slice(-12),
    };
  },

  onLeave(room, pid) {
    const s = room.state as TState;
    if (s.phase !== "over" && s.seats.includes(pid)) room.state = null; // round abandoned
  },
};
