"use client";

const SUIT_SYMBOL: Record<string, string> = { C: "♣", S: "♠", H: "♥", D: "♦" };

export function rankLabel(c: string) {
  return c[0] === "T" ? "10" : c[0];
}

export function cardLabel(c: string) {
  return rankLabel(c) + SUIT_SYMBOL[c[1]];
}

export function Card({
  card,
  selected,
  onClick,
  small,
  highlight,
  bad,
}: {
  card: string;
  selected?: boolean;
  onClick?: () => void;
  small?: boolean;
  highlight?: boolean;
  bad?: boolean;
}) {
  if (card === "??") return <div className={`card back ${small ? "small" : ""}`} />;
  const red = card[1] === "H" || card[1] === "D";
  const cls = `card ${red ? "red" : ""} ${selected ? "selected" : ""} ${small ? "small" : ""} ${highlight ? "highlight" : ""} ${bad ? "bad" : ""} ${onClick ? "clickable" : ""}`;
  const face = (
    <>
      <span className="corner">
        {rankLabel(card)}
        <br />
        {SUIT_SYMBOL[card[1]]}
      </span>
      <span className="pip">{SUIT_SYMBOL[card[1]]}</span>
    </>
  );
  // A card you can't tap is a plain element, so taps reach whatever it sits on (e.g. a meld).
  if (!onClick)
    return (
      <div className={cls} aria-label={cardLabel(card)}>
        {face}
      </div>
    );
  return (
    <button type="button" className={cls} onClick={onClick} aria-label={cardLabel(card)}>
      {face}
    </button>
  );
}

export function CardBacks({ count, max = 6 }: { count: number; max?: number }) {
  return (
    <div className="backs">
      {Array.from({ length: Math.min(count, max) }, (_, i) => (
        <div key={i} className="card back mini" />
      ))}
      <span className="count">{count}</span>
    </div>
  );
}
