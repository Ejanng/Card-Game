"use client";
import { useEffect, useMemo, useState } from "react";
import { Card, CardBacks } from "./Card";
import { RoomView, useNames } from "./useRoom";

const RANKS = "A23456789TJQK";
const SUITS = "CSHD";

type Props = { view: RoomView; act: (a: any) => Promise<boolean>; busy: boolean };

export function TongitsTable({ view, act, busy }: Props) {
  const s = view.state;
  const name = useNames(view);
  const [sel, setSel] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"rank" | "suit">("suit");
  const hand: string[] | null = s.hand;
  const myTurn = s.turn === view.me && s.phase !== "over";

  // Drop selections that are no longer in hand.
  useEffect(() => {
    if (hand) setSel((x) => x.filter((c) => hand.includes(c)));
  }, [hand?.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = useMemo(() => {
    if (!hand) return [];
    const r = (c: string) => RANKS.indexOf(c[0]);
    const su = (c: string) => SUITS.indexOf(c[1]);
    return hand.slice().sort((a, b) => (sortBy === "rank" ? r(a) - r(b) || su(a) - su(b) : su(a) - su(b) || r(a) - r(b)));
  }, [hand, sortBy]);

  const toggle = (c: string) => setSel((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  const run = async (a: any) => {
    if (await act(a)) setSel([]);
  };

  const others = s.seats.filter((x: any) => x.id !== view.me);
  const meSeat = s.seats.find((x: any) => x.id === view.me);
  const canCallDraw = myTurn && s.phase === "draw" && !s.firstTurn && meSeat?.hasMeld && !meSeat?.sapawBlocked;
  const myResponse = s.challenge?.responses?.[view.me];
  const topDiscard = s.discard[s.discard.length - 1];

  let hint = "";
  if (s.phase === "over") hint = "";
  else if (s.phase === "challenge") hint = `${name(s.challenge.caller)} called a draw. Waiting for answers…`;
  else if (!myTurn) hint = `Waiting for ${name(s.turn)}…`;
  else if (s.phase === "draw") hint = "Your turn: draw from the stock, or select 2+ cards that make a meld with the top discard and tap the discard.";
  else hint = "Lay down melds, tap a meld on the table to lay off (sapaw) selected cards, then discard 1 card.";

  return (
    <div className="tongits">
      <div className="opponents">
        {others.map((o: any) => (
          <div key={o.id} className={`opponent ${s.turn === o.id ? "active" : ""}`}>
            <div className="opp-name">
              {o.id === s.dealer && <span title="Dealer">🎴 </span>}
              {name(o.id)}
              {!o.hasMeld && <span className="tag">no meld</span>}
            </div>
            <CardBacks count={o.cardCount} />
          </div>
        ))}
      </div>

      <div className="felt">
        <div className="piles">
          <button
            className="pile stock"
            disabled={!(myTurn && s.phase === "draw") || busy}
            onClick={() => run({ type: "draw" })}
            title="Draw from stock"
          >
            <div className="card back" />
            <span>Stock: {s.stockCount}</span>
          </button>
          <div className="pile discard">
            {topDiscard ? (
              <Card
                card={topDiscard}
                highlight={myTurn && s.phase === "draw"}
                onClick={myTurn && s.phase === "draw" && !busy ? () => run({ type: "takeDiscard", cards: sel }) : undefined}
              />
            ) : (
              <div className="card empty" />
            )}
            <span>Discard ({s.discardCount})</span>
          </div>
        </div>

        <div className="melds">
          {s.melds.length === 0 && <p className="muted">No melds on the table yet.</p>}
          {s.seats.map((seat: any) => {
            const ms = s.melds.filter((m: any) => m.owner === seat.id);
            if (!ms.length) return null;
            return (
              <div key={seat.id} className="meld-group">
                <span className="meld-owner">{seat.id === view.me ? "You" : name(seat.id)}</span>
                {ms.map((m: any) => (
                  <button
                    key={m.id}
                    className={`meld ${myTurn && s.phase === "play" && sel.length ? "targetable" : ""}`}
                    disabled={!(myTurn && s.phase === "play" && sel.length) || busy}
                    onClick={() => run({ type: "layoff", meldId: m.id, cards: sel })}
                    title="Lay off selected cards here"
                  >
                    {m.cards.map((c: string) => (
                      <Card key={c} card={c} small />
                    ))}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {s.phase === "challenge" && myResponse === null && (
        <div className="panel callout">
          <p>
            <strong>{name(s.challenge.caller)}</strong> called a draw! Your hand is worth <strong>{s.handPoints}</strong> points.
            Fight if you think you have fewer points.
          </p>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => run({ type: "respond", choice: "fight" })}>
              Fight (Laban)
            </button>
            <button className="btn" disabled={busy} onClick={() => run({ type: "respond", choice: "fold" })}>
              Fold
            </button>
          </div>
        </div>
      )}

      {s.phase === "over" && s.result && <TongitsResult view={view} act={act} busy={busy} />}

      {hand && (
        <div className={`my-area ${myTurn ? "my-turn" : ""}`}>
          <div className="hand-head">
            <span>
              Your hand: <strong>{s.handPoints}</strong> pts {meSeat?.id === s.dealer && "· 🎴 dealer"}
            </span>
            <span className="row">
              <button className="btn tiny" onClick={() => setSortBy(sortBy === "rank" ? "suit" : "rank")}>
                Sort by {sortBy === "rank" ? "suit" : "rank"}
              </button>
              {sel.length > 0 && (
                <button className="btn tiny" onClick={() => setSel([])}>
                  Clear
                </button>
              )}
            </span>
          </div>
          <div className="hand">
            {sorted.map((c) => (
              <Card key={c} card={c} selected={sel.includes(c)} onClick={s.phase !== "over" ? () => toggle(c) : undefined} />
            ))}
          </div>
          {hint && <p className="hint">{hint}</p>}
          {myTurn && (
            <div className="actions">
              {s.phase === "draw" && (
                <>
                  <button className="btn primary" disabled={busy} onClick={() => run({ type: "draw" })}>
                    Draw from stock
                  </button>
                  <button className="btn" disabled={busy || sel.length < 2 || !topDiscard} onClick={() => run({ type: "takeDiscard", cards: sel })}>
                    Take discard + meld
                  </button>
                  {canCallDraw && (
                    <button className="btn warn" disabled={busy} onClick={() => confirm("Call a draw (Laban)?") && run({ type: "callDraw" })}>
                      Call Draw
                    </button>
                  )}
                </>
              )}
              {s.phase === "play" && (
                <>
                  <button className="btn" disabled={busy || sel.length < 3} onClick={() => run({ type: "meld", cards: sel })}>
                    Lay down meld
                  </button>
                  <button className="btn primary" disabled={busy || sel.length !== 1} onClick={() => run({ type: "discard", card: sel[0] })}>
                    Discard
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {!hand && <p className="muted center">You&apos;re watching this round. You&apos;ll be dealt in next round if there&apos;s a seat.</p>}

      <GameLog log={s.log} />
    </div>
  );
}

function TongitsResult({ view, act, busy }: Props) {
  const r = view.state.result;
  const name = useNames(view);
  const how = r.how === "tongits" ? "TONGITS!" : r.how === "draw" ? "won the draw" : "won when the stock ran out";
  return (
    <div className="panel result">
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
      <NextRound act={act} busy={busy} />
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
