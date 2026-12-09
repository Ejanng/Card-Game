import { Card, GameError, assert, newDeck, rankNum, rankOf, shuffle } from "../cards";
import { GameDef, Room, addChips, nameOf, playerOf } from "./types";

/*
 Blackjack rules used here:
 - 6-deck shoe, reshuffled when under 1/4 is left.
 - Dealer stands on all 17s. Blackjack pays 3:2. Dealer peeks for blackjack
   when showing an Ace or 10.
 - Double down on any first two cards. Split any two cards of equal value, up to 4 hands.
   Split aces get one card each. 21 after a split is not a blackjack.
 - No insurance or surrender.
*/

export const MAX_SEATS = 7;
export const MIN_BET = 10;

export interface BJHand {
  cards: Card[];
  bet: number;
  done: boolean;
  doubled: boolean;
  split: boolean;
  outcome?: "blackjack" | "win" | "push" | "lose" | "bust";
  payout?: number; // net chips won/lost
}

export interface BJState {
  phase: "betting" | "playing" | "over";
  bets: Record<string, number>; // 0 = sitting out
  seats: string[]; // players in the current hand, in order
  hands: Record<string, BJHand[]>;
  dealer: Card[];
  shoe: Card[];
  turn: { p: number; h: number } | null;
  log: string[];
  lastBets: Record<string, number>;
}

function cardValue(c: Card) {
  const n = rankNum(c);
  return n === 1 ? 11 : Math.min(n, 10);
}

export function handValue(cards: Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c);
    if (rankOf(c) === "A") aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

function isBlackjack(h: BJHand | Card[]) {
  const cards = Array.isArray(h) ? h : h.cards;
  if (!Array.isArray(h) && h.split) return false;
  return cards.length === 2 && handValue(cards).total === 21;
}

function draw(s: BJState): Card {
  if (s.shoe.length === 0) s.shoe = shuffle(newDeck(6));
  return s.shoe.shift()!;
}

function advance(room: Room, s: BJState) {
  // Find the next hand that still needs to act.
  let t = s.turn;
  while (t) {
    const id = s.seats[t.p];
    const hands = s.hands[id];
    if (hands && t.h < hands.length && !hands[t.h].done) {
      s.turn = t;
      return;
    }
    if (hands && t.h + 1 < hands.length) t = { p: t.p, h: t.h + 1 };
    else if (t.p + 1 < s.seats.length) t = { p: t.p + 1, h: 0 };
    else t = null;
  }
  s.turn = null;
  dealerPlay(room, s);
}

function dealerPlay(room: Room, s: BJState) {
  const anyLive = s.seats.some((id) => s.hands[id].some((h) => handValue(h.cards).total <= 21 && !isBlackjack(h)));
  if (anyLive) while (handValue(s.dealer).total < 17) s.dealer.push(draw(s));
  settle(room, s);
}

function settle(room: Room, s: BJState) {
  const d = handValue(s.dealer).total;
  const dealerBJ = isBlackjack(s.dealer);
  for (const id of s.seats) {
    for (const h of s.hands[id]) {
      const v = handValue(h.cards).total;
      let ret = 0; // chips returned (bet already taken)
      if (v > 21) h.outcome = "bust";
      else if (isBlackjack(h) && !dealerBJ) (h.outcome = "blackjack"), (ret = h.bet + Math.floor((h.bet * 3) / 2));
      else if (dealerBJ && !isBlackjack(h)) h.outcome = "lose";
      else if (dealerBJ && isBlackjack(h)) (h.outcome = "push"), (ret = h.bet);
      else if (d > 21 || v > d) (h.outcome = "win"), (ret = h.bet * 2);
      else if (v === d) (h.outcome = "push"), (ret = h.bet);
      else h.outcome = "lose";
      h.payout = ret - h.bet;
      addChips(room, id, ret);
    }
  }
  s.phase = "over";
  s.log.push(`Dealer has ${dealerBJ ? "blackjack" : d > 21 ? "bust (" + d + ")" : d}.`);
}

function deal(room: Room, s: BJState) {
  s.seats = room.players.filter((p) => (s.bets[p.id] ?? 0) > 0).map((p) => p.id).slice(0, MAX_SEATS);
  assert(s.seats.length > 0, "Nobody placed a bet.");
  if (s.shoe.length < 78) {
    s.shoe = shuffle(newDeck(6));
    s.log.push("Shuffling a fresh shoe.");
  }
  s.hands = {};
  for (const id of s.seats) {
    const bet = s.bets[id];
    addChips(room, id, -bet);
    s.lastBets[id] = bet;
    s.hands[id] = [{ cards: [], bet, done: false, doubled: false, split: false }];
  }
  s.dealer = [];
  for (let r = 0; r < 2; r++) {
    for (const id of s.seats) s.hands[id][0].cards.push(draw(s));
    s.dealer.push(draw(s));
  }
  s.phase = "playing";
  for (const id of s.seats) if (isBlackjack(s.hands[id][0])) s.hands[id][0].done = true;
  const up = s.dealer[0];
  if (cardValue(up) >= 10 && isBlackjack(s.dealer)) {
    s.log.push("Dealer checks... BLACKJACK!");
    s.turn = null;
    settle(room, s);
    return;
  }
  s.turn = { p: 0, h: 0 };
  advance(room, s);
}

function maybeDeal(room: Room, s: BJState) {
  const everyone = room.players.slice(0, MAX_SEATS);
  if (everyone.length && everyone.every((p) => p.id in s.bets) && everyone.some((p) => s.bets[p.id] > 0)) deal(room, s);
}

export const blackjack: GameDef = {
  title: "Blackjack",
  minPlayers: 1,
  maxPlayers: MAX_SEATS,

  newRound(room) {
    const prev = room.state as BJState | null;
    return {
      phase: "betting",
      bets: {},
      seats: [],
      hands: {},
      dealer: [],
      shoe: prev?.shoe ?? shuffle(newDeck(6)),
      turn: null,
      log: prev ? prev.log.slice(-4) : [],
      lastBets: prev?.lastBets ?? {},
    } as BJState;
  },

  isOver: (s: BJState) => s.phase === "over",

  act(room, pid, a) {
    const s = room.state as BJState;
    const me = playerOf(room, pid)!;
    const name = nameOf(room, pid);

    if (a.type === "bet") {
      assert(s.phase === "betting", "Betting is closed.");
      const amt = Math.floor(Number(a.amount));
      assert(Number.isFinite(amt) && amt >= 0, "Invalid bet.");
      assert(amt === 0 || amt >= MIN_BET, `Minimum bet is ${MIN_BET}.`);
      assert(amt <= me.chips, "You don't have enough chips.");
      s.bets[pid] = amt;
      s.log.push(amt ? `${name} bets ${amt}.` : `${name} sits out.`);
      maybeDeal(room, s);
      return;
    }
    if (a.type === "dealNow") {
      assert(s.phase === "betting", "Already dealt.");
      assert(pid === room.hostId, "Only the host can force the deal.");
      deal(room, s);
      return;
    }

    assert(s.phase === "playing" && s.turn, "No hand in play.");
    assert(s.seats[s.turn.p] === pid, "It's not your turn.");
    const hands = s.hands[pid];
    const h = hands[s.turn.h];

    switch (a.type) {
      case "hit": {
        h.cards.push(draw(s));
        const v = handValue(h.cards).total;
        if (v >= 21) h.done = true;
        s.log.push(`${name} hits${v > 21 ? " and busts" : ""}.`);
        break;
      }
      case "stand":
        h.done = true;
        s.log.push(`${name} stands on ${handValue(h.cards).total}.`);
        break;
      case "double":
        assert(h.cards.length === 2, "You can only double on your first two cards.");
        assert(me.chips >= h.bet, "Not enough chips to double.");
        addChips(room, pid, -h.bet);
        h.bet *= 2;
        h.doubled = true;
        h.cards.push(draw(s));
        h.done = true;
        s.log.push(`${name} doubles down.`);
        break;
      case "split": {
        assert(h.cards.length === 2 && cardValue(h.cards[0]) === cardValue(h.cards[1]), "You can only split two cards of equal value.");
        assert(hands.length < 4, "Maximum 4 hands.");
        assert(me.chips >= h.bet, "Not enough chips to split.");
        addChips(room, pid, -h.bet);
        const aces = rankOf(h.cards[0]) === "A";
        const second: BJHand = { cards: [h.cards.pop()!], bet: h.bet, done: false, doubled: false, split: true };
        h.split = true;
        h.cards.push(draw(s));
        second.cards.push(draw(s));
        hands.splice(s.turn.h + 1, 0, second);
        for (const x of [h, second]) if (aces || handValue(x.cards).total === 21) x.done = true;
        s.log.push(`${name} splits.`);
        break;
      }
      default:
        throw new GameError("Unknown action.");
    }
    advance(room, s);
  },

  view(room, pid) {
    const s = room.state as BJState;
    const hideHole = s.phase === "playing";
    const dealer = hideHole ? [s.dealer[0], "??"] : s.dealer;
    return {
      phase: s.phase,
      bets: s.bets,
      lastBets: s.lastBets,
      seats: s.seats,
      hands: Object.fromEntries(
        Object.entries(s.hands).map(([id, hs]) => [id, hs.map((h) => ({ ...h, value: handValue(h.cards) }))])
      ),
      dealer,
      dealerValue: hideHole ? handValue([s.dealer[0]]) : handValue(s.dealer),
      turn: s.turn ? { id: s.seats[s.turn.p], h: s.turn.h } : null,
      shoeCount: s.shoe.length,
      minBet: MIN_BET,
      log: s.log.slice(-10),
    };
  },

  onLeave(room, pid) {
    const s = room.state as BJState;
    delete s.bets[pid];
    if (s.phase === "betting") {
      maybeDeal(room, s);
    } else if (s.phase === "playing" && s.hands[pid]) {
      for (const h of s.hands[pid]) h.done = true;
      if (s.turn && s.seats[s.turn.p] === pid) advance(room, s);
    }
  },
};
