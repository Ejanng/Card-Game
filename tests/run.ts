// Simulated play-throughs and rule checks for the game engines. Run: npm test
import { GameError } from "../lib/cards";
import { blackjack, handValue } from "../lib/games/blackjack";
import { beats, classify, pusoy } from "../lib/games/pusoy";
import { bestMelds, handPoints, hasHiddenMeld, isMeld, tongits, TState } from "../lib/games/tongits";
import { Room } from "../lib/games/types";

let failures = 0;
function check(cond: unknown, msg: string) {
  if (!cond) {
    failures++;
    console.error("FAIL:", msg);
  }
}

function makeRoom(game: Room["game"], n: number): Room {
  return {
    code: "TEST",
    game,
    hostId: "p0",
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, token: `t${i}`, name: `P${i}`, chips: 1000, joinedAt: i })),
    state: null,
    version: 1,
    chat: [],
    chatSeq: 0,
    createdAt: 0,
  };
}
const totalChips = (r: Room) => r.players.reduce((s, p) => s + p.chips, 0);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function combos<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [h, ...t] = arr;
  return [...combos(t, k - 1).map((c) => [h, ...c]), ...combos(t, k)];
}

// ---------- Rule unit checks ----------
check(isMeld(["3H", "4H", "5H"]), "run 3-4-5");
check(isMeld(["AS", "2S", "3S"]), "run A-2-3");
check(!isMeld(["QS", "KS", "AS"]), "Q-K-A is not a run");
check(isMeld(["7C", "7D", "7S"]), "set of 7s");
check(!isMeld(["7C", "7D"]), "pair is not a meld");
check(!isMeld(["3H", "4H", "5S"]), "mixed suit run");
check(hasHiddenMeld(["7C", "7D", "7S", "7H", "2C"]), "hidden: four of a kind");
check(handPoints(["4H", "5H", "6H", "7H", "7C", "7D", "KS"]) === 10, "best arrangement: run 4-6 + set of 7s, K left = 10");
check(handPoints(["AS", "2S", "3S", "9C"]) === 9, "melded cards don't count");
check(handPoints(["2C", "5D", "KH"]) === 17, "no melds: all count");
check(bestMelds(["7C", "7D", "7S", "7H"]).flat().length === 4, "four of a kind fully melded");
// Take the discard and sapaw it onto a dropped meld
{
  const r = makeRoom("tongits", 2);
  r.state = tongits.newRound(r);
  const s = r.state as TState;
  const [a, b] = s.seats;
  s.firstTurn = false;
  s.phase = "draw";
  s.turn = s.seats.indexOf(b);
  for (const id of s.seats) s.hands[id] = s.hands[id].filter((c) => !["5H", "6H", "7H", "8H"].includes(c));
  s.stock = s.stock.filter((c) => !["5H", "6H", "7H", "8H"].includes(c));
  s.melds.push({ id: 50, owner: a, cards: ["5H", "6H", "7H"] });
  s.discard = ["8H"];
  tongits.act(r, b, { type: "takeDiscard", meldId: 50 });
  check(s.melds[0].cards.length === 4 && s.discard.length === 0 && (s.phase as string) === "play", "discard sapaw onto other player's meld");
  check(s.sapawBlocked[a] === true, "sapaw blocks owner's next fight");
  // and onto own meld via hand cards
  s.hands[b].push("4H");
  tongits.act(r, b, { type: "layoff", meldId: 50, cards: ["4H"] });
  check(s.melds[0].cards.length === 5, "sapaw from hand");
}
check(hasHiddenMeld(["3H", "4H", "5H", "6H", "7H", "KC"]), "hidden: 5-card straight flush");
check(!hasHiddenMeld(["3H", "4H", "5H", "6H", "KC"]), "4-card run is not hidden meld");
check(!hasHiddenMeld(["7C", "7D", "7S", "2C"]), "3 of a kind is not hidden meld");
// Fight-back eligibility: a player with no dropped meld and no hidden meld must fold
{
  const r = makeRoom("tongits", 3);
  r.state = tongits.newRound(r);
  const s = r.state as TState;
  s.firstTurn = false;
  s.phase = "draw";
  s.turn = 0;
  const [a, b, c] = s.seats;
  s.melds.push({ id: 99, owner: a, cards: ["2S", "3S", "4S"] });
  s.hands[b] = ["9C", "9D", "9S", "9H", "KC"]; // hidden four of a kind -> may fight back
  s.hands[c] = ["2C", "5D", "8H", "JC", "KD"]; // nothing -> must fold
  tongits.act(r, a, { type: "callDraw" });
  check(s.challenge?.responses[b] === null, "hidden meld can fight back");
  check(s.challenge?.responses[c] === "fold", "no meld must fold");
  // caller without a dropped meld can't fight
  const r2 = makeRoom("tongits", 2);
  r2.state = tongits.newRound(r2);
  r2.state.firstTurn = false;
  r2.state.phase = "draw";
  let threw = false;
  try { tongits.act(r2, r2.state.seats[r2.state.turn], { type: "callDraw" }); } catch (e) { threw = e instanceof GameError; }
  check(threw, "can't fight without a dropped meld");
}

check(classify(["3C", "4D", "5H", "6S", "7C"])?.kind === "straight", "straight");
check(classify(["JC", "QD", "KH", "AS", "2C"])?.kind === "straight", "J-Q-K-A-2 straight");
check(classify(["KC", "AD", "2H", "3S", "4C"]) === null, "no wrap straight");
check(classify(["3C", "5C", "9C", "JC", "KC"])?.kind === "flush", "flush");
check(classify(["3C", "3D", "3H", "9S", "9C"])?.kind === "fullhouse", "full house");
check(classify(["3C", "3D", "3H", "3S", "9C"])?.kind === "quads", "quads");
check(classify(["3H", "4H", "5H", "6H", "7H"])?.kind === "straightflush", "straight flush");
check(classify(["3C", "4C"]) === null, "non-pair");
check(beats(classify(["2C"])!, classify(["AD"])!), "2 beats A");
check(beats(classify(["3D"])!, classify(["3S"])!), "3♦ beats 3♠");
check(!beats(classify(["3S"])!, classify(["3D"])!), "3♠ doesn't beat 3♦");
check(beats(classify(["5C", "5D"])!, classify(["5S", "5H"])!), "pair with ♦ beats pair with ♥");
check(beats(classify(["3C", "5C", "9C", "JC", "KC"])!, classify(["9C", "TD", "JH", "QS", "KD"])!), "flush beats straight");
check(beats(classify(["4C", "4D", "4H", "3S", "3C"])!, classify(["2C", "5C", "9C", "JC", "KC"])!), "full house beats flush");
check(!beats(classify(["3C", "4C"].slice(0, 1))!, classify(["3D", "3H"])!), "size mismatch");

check(handValue(["AS", "KD"]).total === 21, "BJ = 21");
check(handValue(["AS", "AD", "9C"]).total === 21, "A A 9 = 21");
check(handValue(["KS", "QD", "5C"]).total === 25, "bust 25");
check(handValue(["AS", "6D"]).soft, "soft 17");

// ---------- Tong-its random play ----------
function tongitsMove(room: Room) {
  const s = room.state as TState;
  if (s.phase === "challenge") {
    const id = Object.keys(s.challenge!.responses).find((k) => s.challenge!.responses[k] === null)!;
    tongits.act(room, id, { type: "respond", choice: pick(["fight", "fold"]) });
    return;
  }
  const id = s.seats[s.turn];
  const hand = s.hands[id];
  if (s.phase === "draw") {
    if (Math.random() < 0.03) {
      try {
        tongits.act(room, id, { type: "callDraw" });
        return;
      } catch (e) {
        if (!(e instanceof GameError)) throw e;
      }
    }
    const top = s.discard[s.discard.length - 1];
    if (top)
      for (const k of [2, 3])
        for (const c of combos(hand, k))
          if (isMeld([...c, top])) {
            tongits.act(room, id, { type: "takeDiscard", cards: c });
            return;
          }
    tongits.act(room, id, { type: "draw" });
    return;
  }
  // play phase: meld whatever we can, lay off, then discard
  for (const k of [3, 4])
    for (const c of combos(hand, k))
      if (isMeld(c)) {
        tongits.act(room, id, { type: "meld", cards: c });
        return;
      }
  for (const card of hand)
    for (const m of s.melds)
      if (isMeld([...m.cards, card])) {
        tongits.act(room, id, { type: "layoff", cards: [card], meldId: m.id });
        return;
      }
  tongits.act(room, id, { type: "discard", card: pick(hand) });
}

const tongitsWins: Record<string, number> = {};
for (let g = 0; g < 400; g++) {
  const room = makeRoom("tongits", g % 2 ? 3 : 2);
  room.state = tongits.newRound(room);
  const s0 = room.state as TState;
  check(s0.hands[s0.seats[s0.dealer]].length === 13, "dealer has 13");
  for (let i = 0; i < 500 && !tongits.isOver(room.state); i++) tongitsMove(room);
  const s = room.state as TState;
  check(s.phase === "over", "tongits game finishes");
  if (s.result) tongitsWins[s.result.how] = (tongitsWins[s.result.how] ?? 0) + 1;
  check(totalChips(room) === 1000 * room.players.length, "tongits chips conserved");
  // card conservation
  const all = [...s.stock, ...s.discard, ...s.melds.flatMap((m) => m.cards), ...Object.values(s.hands).flat()];
  check(all.length === 52 && new Set(all).size === 52, "tongits 52 unique cards");
  // invalid move check
  let threw = false;
  try {
    tongits.act(room, "p1", { type: "draw" });
  } catch (e) {
    threw = e instanceof GameError;
  }
  check(threw, "no moves after game over");
  // next round: winner deals
  const winner = s.result!.winner;
  room.state = tongits.newRound(room);
  check((room.state as TState).seats[(room.state as TState).dealer] === winner, "winner deals next");
}
console.log("Tong-its results:", tongitsWins);

// ---------- Pusoy random play ----------
let pusoyGames = 0;
for (let g = 0; g < 400; g++) {
  const n = 2 + (g % 3);
  const room = makeRoom("pusoy", n);
  room.state = pusoy.newRound(room);
  for (let round = 0; round < 2; round++) {
    let steps = 0;
    while (!pusoy.isOver(room.state) && steps++ < 2000) {
      const s = room.state;
      const id = s.seats[s.turn];
      const hand: string[] = s.hands[id];
      let candidates: string[][] = [];
      for (const k of s.table ? [s.table.combo.size] : [5, 3, 2, 1]) {
        for (const c of combos(hand, k)) {
          const cb = classify(c);
          if (!cb) continue;
          if (s.mustInclude && !c.includes(s.mustInclude)) continue;
          if (s.table && !beats(cb, s.table.combo)) continue;
          candidates.push(c);
          if (candidates.length > 30) break;
        }
        if (candidates.length) break;
      }
      if (candidates.length && (Math.random() < 0.8 || !s.table)) pusoy.act(room, id, { type: "play", cards: pick(candidates) });
      else pusoy.act(room, id, { type: "pass" });
    }
    check(pusoy.isOver(room.state), "pusoy finishes");
    check(totalChips(room) === 1000 * n, "pusoy chips conserved");
    pusoyGames++;
    const w = room.state.result.winner;
    room.state = pusoy.newRound(room);
    check(room.state.seats[room.state.turn] === w && room.state.mustInclude === null, "pusoy winner leads next");
  }
}
// leader must include lowest card
{
  const room = makeRoom("pusoy", 4);
  room.state = pusoy.newRound(room);
  check(room.state.mustInclude === "3C", "4 players: 3♣ leads");
  const id = room.state.seats[room.state.turn];
  const other = room.state.hands[id].find((c: string) => c !== "3C");
  let threw = false;
  try {
    pusoy.act(room, id, { type: "play", cards: [other] });
  } catch (e) {
    threw = e instanceof GameError;
  }
  check(threw, "must include 3♣");
}
console.log("Pusoy games:", pusoyGames);

// ---------- Blackjack random play ----------
let bjRounds = 0;
const room = makeRoom("blackjack", 4);
room.state = blackjack.newRound(room);
for (let r = 0; r < 600; r++) {
  const before = totalChips(room);
  for (const p of room.players) blackjack.act(room, p.id, { type: "bet", amount: p.chips >= 10 ? pick([0, 10, 50, 100].filter((b) => b <= p.chips)) || 0 : 0 });
  if (room.state.phase === "betting") {
    // nobody bet
    room.state = blackjack.newRound(room);
    continue;
  }
  let steps = 0;
  while (room.state.phase === "playing" && steps++ < 200) {
    const s = room.state;
    const id = s.seats[s.turn.p];
    const h = s.hands[id][s.turn.h];
    const opts = ["hit", "stand"];
    if (h.cards.length === 2) opts.push("double", "split");
    try {
      blackjack.act(room, id, { type: pick(opts) });
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
    }
  }
  check(room.state.phase === "over", "blackjack round finishes");
  const s = room.state;
  // Dealer rules
  const dv = handValue(s.dealer).total;
  const allBust = s.seats.every((id: string) => s.hands[id].every((h: any) => h.outcome === "bust" || h.outcome === "blackjack"));
  if (!allBust && !(s.dealer.length === 2 && dv === 21)) check(dv >= 17, "dealer draws to 17");
  // chip accounting: change == sum of payouts
  const net = s.seats.reduce((sum: number, id: string) => sum + s.hands[id].reduce((x: number, h: any) => x + h.payout, 0), 0);
  check(totalChips(room) - before === net, "blackjack chip accounting");
  check(room.players.every((p) => p.chips >= 0), "no negative chips in blackjack");
  // hole card hidden while playing (checked on next round's view below)
  room.state = blackjack.newRound(room);
  bjRounds++;
  for (const p of room.players) if (p.chips < 10) p.chips = 1000;
}
{
  const r2 = makeRoom("blackjack", 2);
  r2.state = blackjack.newRound(r2);
  blackjack.act(r2, "p0", { type: "bet", amount: 10 });
  blackjack.act(r2, "p1", { type: "bet", amount: 10 });
  if (r2.state.phase === "playing") {
    const v = blackjack.view(r2, "p0");
    check(v.dealer[1] === "??" && !JSON.stringify(v).includes(`"${r2.state.dealer[1]}"`) || r2.state.dealer[1] === r2.state.dealer[0] || JSON.stringify(v.hands).includes(r2.state.dealer[1]), "hole card hidden");
    check(!("shoe" in v), "shoe hidden");
  }
}
console.log("Blackjack rounds:", bjRounds);

// ---------- Hidden information ----------
{
  const r = makeRoom("tongits", 3);
  r.state = tongits.newRound(r);
  const v = tongits.view(r, "p0");
  const others = [...r.state.hands.p1, ...r.state.hands.p2, ...r.state.stock];
  const json = JSON.stringify(v);
  check(others.every((c: string) => !json.includes(`"${c}"`)), "tongits view hides other hands and stock");
  const r3 = makeRoom("pusoy", 4);
  r3.state = pusoy.newRound(r3);
  const j3 = JSON.stringify(pusoy.view(r3, "p0"));
  check([...r3.state.hands.p1, ...r3.state.hands.p2].filter((c: string) => c !== r3.state.mustInclude).every((c: string) => !j3.includes(`"${c}"`)), "pusoy view hides other hands");
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nAll checks passed ✔");
