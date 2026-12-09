"use client";
import { useEffect, useState } from "react";
import { Card } from "./Card";
import { GameLog, NextRound } from "./TongitsTable";
import { RoomView, useNames } from "./useRoom";

type Props = { view: RoomView; act: (a: any) => Promise<boolean>; busy: boolean };

const OUTCOME: Record<string, string> = {
  blackjack: "Blackjack!",
  win: "Win",
  push: "Push",
  lose: "Lose",
  bust: "Bust",
};

function valueLabel(v: { total: number; soft: boolean }, cards: string[]) {
  if (cards.length === 2 && v.total === 21) return "21";
  return v.soft && v.total < 21 ? `${v.total - 10}/${v.total}` : String(v.total);
}

export function BlackjackTable({ view, act, busy }: Props) {
  const s = view.state;
  const name = useNames(view);
  const me = view.players.find((p) => p.id === view.me)!;
  const isHost = view.me === view.hostId;
  const [bet, setBet] = useState<number>(s.lastBets?.[view.me] ?? 50);

  useEffect(() => {
    if (bet > me.chips) setBet(Math.max(s.minBet, Math.min(me.chips, 50)));
  }, [me.chips]); // eslint-disable-line react-hooks/exhaustive-deps

  const myBet = s.bets[view.me];
  const myTurn = s.turn?.id === view.me;
  const myHand = myTurn ? s.hands[view.me][s.turn.h] : null;
  const canDouble = myHand && myHand.cards.length === 2 && me.chips >= myHand.bet;
  const canSplit =
    myHand &&
    myHand.cards.length === 2 &&
    s.hands[view.me].length < 4 &&
    me.chips >= myHand.bet &&
    Math.min(10, "A23456789TJQK".indexOf(myHand.cards[0][0]) + 1) === Math.min(10, "A23456789TJQK".indexOf(myHand.cards[1][0]) + 1);

  const waitingOn = view.players.filter((p) => !(p.id in s.bets)).map((p) => p.name);

  return (
    <div className="blackjack">
      <div className="felt dealer-area">
        <div className="dealer-label">
          Dealer {s.dealer.length > 0 && <span className="value">{valueLabel(s.dealerValue, s.dealer)}</span>}
        </div>
        <div className="row">
          {s.dealer.length ? s.dealer.map((c: string, i: number) => <Card key={i} card={c} />) : <p className="muted">Place your bets!</p>}
        </div>
        <p className="muted small">Dealer stands on 17 · Blackjack pays 3:2 · Shoe: {s.shoeCount} cards</p>
      </div>

      {s.phase !== "betting" && (
        <div className="bj-seats">
          {s.seats.map((id: string) => (
            <div key={id} className={`bj-seat ${s.turn?.id === id ? "active" : ""} ${id === view.me ? "mine" : ""}`}>
              <div className="opp-name">{id === view.me ? "You" : name(id)}</div>
              {(s.hands[id] ?? []).map((h: any, i: number) => (
                <div key={i} className={`bj-hand ${s.turn?.id === id && s.turn.h === i ? "current" : ""}`}>
                  <div className="row">
                    {h.cards.map((c: string, j: number) => (
                      <Card key={j} card={c} small />
                    ))}
                  </div>
                  <div className="bj-meta">
                    <span className="value">{valueLabel(h.value, h.cards)}</span>
                    <span>🪙 {h.bet}{h.doubled && " (x2)"}</span>
                    {h.outcome && (
                      <span className={`outcome ${h.payout > 0 ? "pos" : h.payout < 0 ? "neg" : ""}`}>
                        {OUTCOME[h.outcome]} {h.payout > 0 ? `+${h.payout}` : h.payout < 0 ? h.payout : ""}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {s.phase === "betting" && (
        <div className="panel betting">
          {myBet === undefined ? (
            <>
              <h3>Place your bet</h3>
              <div className="row wrap">
                {[10, 25, 50, 100, 250].map((v) => (
                  <button key={v} className={`chip-btn ${bet === v ? "on" : ""}`} disabled={v > me.chips} onClick={() => setBet(v)}>
                    {v}
                  </button>
                ))}
                <input
                  type="number"
                  className="bet-input"
                  min={s.minBet}
                  max={me.chips}
                  value={bet}
                  onChange={(e) => setBet(Math.floor(Number(e.target.value)))}
                />
              </div>
              <div className="row">
                <button className="btn primary" disabled={busy || bet < s.minBet || bet > me.chips} onClick={() => act({ type: "bet", amount: bet })}>
                  Bet {bet}
                </button>
                <button className="btn" disabled={busy} onClick={() => act({ type: "bet", amount: 0 })}>
                  Sit out
                </button>
              </div>
              {me.chips < s.minBet && <p className="hint">Out of chips? Use &quot;Reset my chips&quot; in the players panel.</p>}
            </>
          ) : (
            <p>{myBet > 0 ? `You bet ${myBet}.` : "You're sitting out this hand."}</p>
          )}
          {waitingOn.length > 0 && <p className="muted">Waiting for: {waitingOn.join(", ")}</p>}
          {isHost && waitingOn.length > 0 && Object.values(s.bets).some((b: any) => b > 0) && (
            <button className="btn small" disabled={busy} onClick={() => act({ type: "dealNow" })}>
              Deal now (others sit out)
            </button>
          )}
        </div>
      )}

      {s.phase === "playing" && (
        <div className="panel">
          {myTurn ? (
            <>
              <p className="hint">
                Your turn{s.hands[view.me].length > 1 ? ` (hand ${s.turn.h + 1})` : ""}: you have {valueLabel(myHand.value, myHand.cards)}.
              </p>
              <div className="actions">
                <button className="btn primary" disabled={busy} onClick={() => act({ type: "hit" })}>
                  Hit
                </button>
                <button className="btn" disabled={busy} onClick={() => act({ type: "stand" })}>
                  Stand
                </button>
                {canDouble && (
                  <button className="btn" disabled={busy} onClick={() => act({ type: "double" })}>
                    Double
                  </button>
                )}
                {canSplit && (
                  <button className="btn" disabled={busy} onClick={() => act({ type: "split" })}>
                    Split
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Waiting for {s.turn ? name(s.turn.id) : "the dealer"}…</p>
          )}
        </div>
      )}

      {s.phase === "over" && (
        <div className="panel center">
          <NextRound act={act} busy={busy} />
        </div>
      )}

      <GameLog log={s.log} />
    </div>
  );
}
