"use client";
import { useEffect, useMemo, useState } from "react";
import { bestMelds, isMeld, isRun, rawPoints } from "@/lib/games/tongits";
import { Card, CardBacks } from "./Card";
import { RoomView, useNames } from "./useRoom";

const RANKS = "A23456789TJQK";
const SUITS = "CSHD";
const rIdx = (c: string) => RANKS.indexOf(c[0]);
const sIdx = (c: string) => SUITS.indexOf(c[1]);

type Props = { view: RoomView; act: (a: any) => Promise<boolean>; busy: boolean };

/** Hand groups are a personal arrangement, saved on this device only. */
function useGroups(code: string, hand: string[] | null) {
  const key = `cardnight:groups:${code}`;
  const [groups, setGroups] = useState<string[][]>([]);
  useEffect(() => {
    try {
      setGroups(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      setGroups([]);
    }
  }, [key]);
  // Keep groups in sync with the hand: drop missing cards and groups that stop being valid.
  const valid = useMemo(() => {
    if (!hand) return [];
    return groups.map((g) => g.filter((c) => hand.includes(c))).filter((g) => isMeld(g));
  }, [groups, hand]);
  const save = (g: string[][]) => {
    setGroups(g);
    localStorage.setItem(key, JSON.stringify(g));
  };
  return [valid, save] as const;
}

function sortGroup(g: string[]) {
  return g.slice().sort((a, b) => (isRun(g) ? rIdx(a) - rIdx(b) : sIdx(a) - sIdx(b)));
}

/** Auto-grouping: the arrangement that leaves the fewest points. */
function autoGroup(hand: string[]): string[][] {
  return bestMelds(hand).map(sortGroup);
}

export function TongitsTable({ view, act, busy }: Props) {
  const s = view.state;
  const name = useNames(view);
  const [sel, setSel] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"rank" | "suit">("suit");
  const hand: string[] | null = s.hand;
  const [groups, setGroups] = useGroups(view.code, hand);
  const myTurn = s.turn === view.me && s.phase !== "over";

  useEffect(() => {
    if (hand) setSel((x) => x.filter((c) => hand.includes(c)));
  }, [hand?.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const loose = useMemo(() => {
    if (!hand) return [];
    const grouped = new Set(groups.flat());
    return hand
      .filter((c) => !grouped.has(c))
      .sort((a, b) => (sortBy === "rank" ? rIdx(a) - rIdx(b) || sIdx(a) - sIdx(b) : sIdx(a) - sIdx(b) || rIdx(a) - rIdx(b)));
  }, [hand, groups, sortBy]);

  const toggle = (c: string) => setSel((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  const run = async (a: any) => {
    if (await act(a)) setSel([]);
  };
  const makeGroup = () => {
    setGroups([...groups.map((g) => g.filter((c) => !sel.includes(c))), sortGroup(sel)]);
    setSel([]);
  };

  // Seats in turn order, starting after me: next player on the right, the one after on the left.
  const myIdx = Math.max(0, s.seats.findIndex((x: any) => x.id === view.me));
  const order = s.seats.map((_: any, i: number) => s.seats[(myIdx + i) % s.seats.length]);
  const meSeat = s.seats.find((x: any) => x.id === view.me);
  const others = order.filter((x: any) => x.id !== view.me);
  const right = others[0];
  const left = others[1];

  const canFight = myTurn && s.phase === "draw" && !s.firstTurn && meSeat?.hasMeld && !meSeat?.sapawBlocked;
  const myResponse = s.challenge?.responses?.[view.me];
  const topDiscard = s.discard[s.discard.length - 1];
  const layoffMode = myTurn && s.phase === "play" && sel.length > 0;
  const selIsMeld = sel.length >= 3 && isMeld(sel);
  const drawTurn = myTurn && s.phase === "draw";
  // Points shown = hand minus cards in your valid groups.
  const myPoints = hand ? rawPoints(hand) - rawPoints(groups.flat()) : 0;

  /** "ok" = a valid place to put cards (green), "bad" = invalid (red), "" = nothing to show. */
  const meldStatus = (m: any): "ok" | "bad" | "" => {
    if (layoffMode) return isMeld([...m.cards, ...sel]) ? "ok" : "bad";
    if (drawTurn && topDiscard && sel.length === 0) return isMeld([...m.cards, topDiscard]) ? "ok" : "";
    return "";
  };
  const discardStatus: "ok" | "bad" | "" = !drawTurn || !topDiscard
    ? ""
    : sel.length > 0
      ? sel.length >= 2 && isMeld([...sel, topDiscard]) ? "ok" : "bad"
      : "";
  const discardFitsMeld = drawTurn && topDiscard && s.melds.some((m: any) => isMeld([...m.cards, topDiscard]));

  let hint = "";
  if (s.phase === "challenge") hint = `${name(s.challenge.caller)} called a fight! Waiting for answers…`;
  else if (s.phase === "over") hint = "";
  else if (!myTurn) hint = `Waiting for ${name(s.turn)}…`;
  else if (s.phase === "draw")
    hint = discardFitsMeld
      ? "The discard fits a green meld: tap it to take the discard and sapaw. Or draw from the stock."
      : "Draw from the stock, or select cards that meld with the discard and tap it.";
  else hint = layoffMode ? "Green = you can sapaw here. Red = not valid." : "Drop melds (optional), sapaw, then discard 1 card.";

  const meldsOf = (id: string) => s.melds.filter((m: any) => m.owner === id);
  const meldRow = (id: string) => {
    const ms = meldsOf(id);
    if (!ms.length) return <div className="tg-melds empty">No meld dropped</div>;
    return (
      <div className="tg-melds">
        {ms.map((m: any) => {
          const st = meldStatus(m);
          const onTap =
            st !== "ok" || busy
              ? undefined
              : layoffMode
                ? () => run({ type: "layoff", meldId: m.id, cards: sel })
                : () => run({ type: "takeDiscard", meldId: m.id });
          return (
            <button key={m.id} className={`meld ${st}`} disabled={!onTap} onClick={onTap} title={st === "ok" ? "Sapaw here" : st === "bad" ? "Not valid" : ""}>
              {m.cards.map((c: string) => (
                <Card key={c} card={c} small />
              ))}
            </button>
          );
        })}
      </div>
    );
  };

  const opponent = (seat: any, side: string) =>
    seat ? (
      <div className={`tg-opp ${side} ${s.turn === seat.id && s.phase !== "over" ? "active" : ""}`}>
        <div className="opp-name">
          {seat.id === s.dealer && <span title="Dealer">🎴</span>}
          {name(seat.id)}
          {s.challenge?.responses?.[seat.id] && <span className="tag">{s.challenge.responses[seat.id]}</span>}
          {s.challenge?.caller === seat.id && <span className="tag warn">fight!</span>}
        </div>
        <CardBacks count={seat.cardCount} max={8} />
        {meldRow(seat.id)}
      </div>
    ) : (
      <div className={`tg-opp ${side} empty-seat`} />
    );

  return (
    <div className="tg">
      {opponent(left, "left")}

      <div className="tg-center">
        <div className="piles">
          <button
            className="pile stock"
            disabled={!(myTurn && s.phase === "draw") || busy}
            onClick={() => run({ type: "draw" })}
            title="Draw from stock"
          >
            <div className="card back" />
            <span>Stock {s.stockCount}</span>
          </button>
          <div className="pile discard">
            {topDiscard ? (
              <Card
                card={topDiscard}
                highlight={discardStatus === "ok" || (discardStatus === "" && !!discardFitsMeld)}
                bad={discardStatus === "bad"}
                onClick={discardStatus === "ok" && !busy ? () => run({ type: "takeDiscard", cards: sel }) : undefined}
              />
            ) : (
              <div className="card empty" />
            )}
            <span>Discard {s.discardCount}</span>
          </div>
        </div>
        {hint && <p className="hint">{hint}</p>}
        {s.log.length > 0 && <p className="tg-last muted">{s.log[s.log.length - 1]}</p>}
      </div>

      {opponent(right, "right")}

      {hand ? (
        <div className={`tg-me ${myTurn ? "my-turn" : ""}`}>
          <div className="tg-me-head">
            <strong>You</strong>
            {meSeat?.id === s.dealer && <span title="Dealer">🎴</span>}
            <span className="tag" title="Cards in your valid groups don't count">{myPoints} pts</span>
            {s.handPoints < myPoints && s.phase !== "over" && (
              <button className="tag good tag-btn" onClick={() => hand && setGroups(autoGroup(hand))} title="Regroup to get the lowest points">
                best {s.handPoints}
              </button>
            )}
            {s.hiddenMeld && <span className="tag good">hidden meld</span>}
            {meldRow(view.me)}
          </div>
          <div className="tg-me-body">
            <div className="tg-hand">
              {groups.map((g, i) => (
                <div key={i} className="tg-group">
                  <button className="tg-group-label" onClick={() => setSel(g)} title="Select this group">
                    {isRun(g) ? "Run" : "Set"}
                  </button>
                  <div className="row nowrap">
                    {g.map((c) => (
                      <Card key={c} card={c} selected={sel.includes(c)} onClick={() => toggle(c)} />
                    ))}
                  </div>
                  <button className="tg-ungroup" onClick={() => setGroups(groups.filter((_, j) => j !== i))} title="Ungroup">
                    ✕
                  </button>
                </div>
              ))}
              {loose.map((c) => (
                <Card key={c} card={c} selected={sel.includes(c)} onClick={s.phase !== "over" ? () => toggle(c) : undefined} />
              ))}
            </div>
            <div className="tg-actions">
              {myTurn && s.phase === "draw" && (
                <>
                  <button className="btn primary" disabled={busy} onClick={() => run({ type: "draw" })}>
                    Draw
                  </button>
                  <button className="btn" disabled={busy || discardStatus !== "ok"} onClick={() => run({ type: "takeDiscard", cards: sel })}>
                    Take discard
                  </button>
                  {canFight && (
                    <button className="btn warn" disabled={busy} onClick={() => confirm("Call a fight (draw)?") && run({ type: "callDraw" })}>
                      Fight
                    </button>
                  )}
                </>
              )}
              {myTurn && s.phase === "play" && (
                <>
                  <button className="btn" disabled={busy || !selIsMeld} onClick={() => run({ type: "meld", cards: sel })}>
                    Drop meld
                  </button>
                  <button className="btn primary" disabled={busy || sel.length !== 1} onClick={() => run({ type: "discard", card: sel[0] })}>
                    Discard
                  </button>
                </>
              )}
              {s.phase === "challenge" && myResponse === null && (
                <>
                  <button className="btn warn" disabled={busy} onClick={() => run({ type: "respond", choice: "fight" })}>
                    Fight back
                  </button>
                  <button className="btn" disabled={busy} onClick={() => run({ type: "respond", choice: "fold" })}>
                    Fold
                  </button>
                </>
              )}
              <div className="tg-tools">
                <button className="btn tiny" disabled={!selIsMeld} onClick={makeGroup}>
                  Group
                </button>
                <button className="btn tiny" onClick={() => hand && setGroups(autoGroup(hand))}>
                  Auto
                </button>
                <button className="btn tiny" onClick={() => setSortBy(sortBy === "rank" ? "suit" : "rank")}>
                  {sortBy === "rank" ? "♠♥" : "A-K"}
                </button>
                {sel.length > 0 && (
                  <button className="btn tiny" onClick={() => setSel([])}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="tg-me">
          <p className="muted center">You&apos;re watching this round. You&apos;ll be dealt in next round if there&apos;s a seat.</p>
        </div>
      )}

      {s.phase === "challenge" && myResponse === null && (
        <div className="tg-banner">
          <strong>{name(s.challenge.caller)}</strong> wants to fight! You have <strong>{s.handPoints}</strong> pts. Fight back or fold?
        </div>
      )}

      {s.phase === "over" && s.result && <TongitsResult view={view} act={act} busy={busy} />}
    </div>
  );
}

function TongitsResult({ view, act, busy }: Props) {
  const r = view.state.result;
  const name = useNames(view);
  const [hidden, setHidden] = useState(false);
  const how = r.how === "tongits" ? "TONGITS!" : r.how === "draw" ? "won the fight" : "won when the stock ran out";
  if (hidden)
    return (
      <button className="btn primary tg-result-reopen" onClick={() => setHidden(false)}>
        Show results
      </button>
    );
  return (
    <div className="modal-bg">
      <div className="modal panel result">
        <h2>
          🏆 {name(r.winner)} {how}
        </h2>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Points</th>
              <th>Chips</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(r.points).map((id) => (
              <tr key={id} className={id === r.winner ? "winner" : ""}>
                <td>
                  {name(id)}
                  {r.burned.includes(id) && <span className="tag">burned</span>}
                  {r.fighters.includes(id) && <span className="tag">fought</span>}
                  <div className="mini-hand">
                    {r.hands[id].map((c: string) => (
                      <Card key={c} card={c} small />
                    ))}
                  </div>
                </td>
                <td>{r.points[id]}</td>
                <td className={r.payouts[id] >= 0 ? "pos" : "neg"}>
                  {r.payouts[id] > 0 ? "+" : ""}
                  {r.payouts[id]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ justifyContent: "center" }}>
          <NextRound act={act} busy={busy} />
          <button className="btn" onClick={() => setHidden(true)}>
            View table
          </button>
        </div>
      </div>
    </div>
  );
}

export function NextRound({ act, busy }: { act: (a: any) => Promise<boolean>; busy: boolean }) {
  return (
    <button className="btn primary big" disabled={busy} onClick={() => act({ type: "next" })}>
      Next round
    </button>
  );
}

export function GameLog({ log }: { log: string[] }) {
  if (!log?.length) return null;
  return (
    <details className="log" open>
      <summary>What happened</summary>
      <ul>
        {log
          .slice()
          .reverse()
          .map((l, i) => (
            <li key={i}>{l}</li>
          ))}
      </ul>
    </details>
  );
}
