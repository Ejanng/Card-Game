"use client";
import { useEffect, useState } from "react";
import { Card, CardBacks, cardLabel } from "./Card";
import { GameLog, NextRound } from "./TongitsTable";
import { RoomView, useNames } from "./useRoom";

type Props = { view: RoomView; act: (a: any) => Promise<boolean>; busy: boolean };

const KIND_LABEL: Record<string, string> = {
  single: "Single",
  pair: "Pair",
  triple: "Three of a kind",
  straight: "Straight",
  flush: "Flush",
  fullhouse: "Full house",
  quads: "Four of a kind",
  straightflush: "Straight flush",
};

export function PusoyTable({ view, act, busy }: Props) {
  const s = view.state;
  const name = useNames(view);
  const [sel, setSel] = useState<string[]>([]);
  const hand: string[] | null = s.hand;
  const myTurn = s.turn === view.me && s.phase === "play";

  useEffect(() => {
    if (hand) setSel((x) => x.filter((c) => hand.includes(c)));
  }, [hand?.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (c: string) => setSel((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  const run = async (a: any) => {
    if (await act(a)) setSel([]);
  };

  // Show opponents in turn order starting after me.
  const myIdx = s.seats.findIndex((x: any) => x.id === view.me);
  const others = s.seats
    .map((_: any, i: number) => s.seats[(Math.max(myIdx, 0) + i) % s.seats.length])
    .filter((x: any) => x.id !== view.me);

  let hint = "";
  if (s.phase === "play") {
    if (!myTurn) hint = `Waiting for ${name(s.turn)}…`;
    else if (s.mustInclude) hint = `You lead. Your play must include the ${cardLabel(s.mustInclude)}.`;
    else if (!s.table) hint = "You lead. Play any single, pair, triple or 5-card hand.";
    else hint = `Beat the ${KIND_LABEL[s.table.combo.kind].toLowerCase()} with ${s.table.combo.size} card${s.table.combo.size > 1 ? "s" : ""}, or pass.`;
  }

  return (
    <div className="pusoy">
      <div className="opponents">
        {others.map((o: any) => (
          <div key={o.id} className={`opponent ${s.turn === o.id && s.phase === "play" ? "active" : ""}`}>
            <div className="opp-name">
              {name(o.id)}
              {o.passed && <span className="tag">passed</span>}
              {o.cardCount === 1 && <span className="tag warn">LAST CARD</span>}
            </div>
            <CardBacks count={o.cardCount} max={13} />
          </div>
        ))}
      </div>

      <div className="felt center-felt">
        {s.table ? (
          <div className="trick">
            <div className="trick-label">
              {name(s.table.by)}: {KIND_LABEL[s.table.combo.kind]}
            </div>
            <div className="row">
              {s.table.cards.map((c: string) => (
                <Card key={c} card={c} />
              ))}
            </div>
          </div>
        ) : (
          <p className="muted">{s.phase === "play" ? `${name(s.turn)} leads a new trick.` : ""}</p>
        )}
      </div>

      {s.phase === "over" && s.result && (
        <div className="panel result">
          <h2>🏆 {name(s.result.winner)} wins!</h2>
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>Cards left</th>
                <th>Chips</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(s.result.left).map((id) => (
                <tr key={id} className={id === s.result.winner ? "winner" : ""}>
                  <td>
                    {name(id)}
                    <div className="mini-hand">
                      {s.result.hands[id].map((c: string) => (
                        <Card key={c} card={c} small />
                      ))}
                    </div>
                  </td>
                  <td>{s.result.left[id]}</td>
                  <td className={s.result.payouts[id] >= 0 ? "pos" : "neg"}>
                    {s.result.payouts[id] > 0 ? "+" : ""}
                    {s.result.payouts[id]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <NextRound act={act} busy={busy} />
        </div>
      )}

      {hand ? (
        <div className={`my-area ${myTurn ? "my-turn" : ""}`}>
          <div className="hand-head">
            <span>Your hand ({hand.length})</span>
            {sel.length > 0 && (
              <button className="btn tiny" onClick={() => setSel([])}>
                Clear
              </button>
            )}
          </div>
          <div className="hand">
            {hand.map((c) => (
              <Card
                key={c}
                card={c}
                selected={sel.includes(c)}
                highlight={c === s.mustInclude}
                onClick={s.phase === "play" ? () => toggle(c) : undefined}
              />
            ))}
          </div>
          {hint && <p className="hint">{hint}</p>}
          {myTurn && (
            <div className="actions">
              <button className="btn primary" disabled={busy || sel.length === 0} onClick={() => run({ type: "play", cards: sel })}>
                Play {sel.length > 0 ? `(${sel.length})` : ""}
              </button>
              <button className="btn" disabled={busy || !s.table} onClick={() => run({ type: "pass" })}>
                Pass
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="muted center">You&apos;re watching this round.</p>
      )}

      <GameLog log={s.log} />
    </div>
  );
}
