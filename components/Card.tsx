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
}: {
  card: string;
  selected?: boolean;
  onClick?: () => void;
  small?: boolean;
  highlight?: boolean;
}) {
  if (card === "??") return <div className={`card back ${small ? "small" : ""}`} />;
  const red = card[1] === "H" || card[1] === "D";
  return (
    <button
      type="button"
      className={`card ${red ? "red" : ""} ${selected ? "selected" : ""} ${small ? "small" : ""} ${highlight ? "highlight" : ""} ${onClick ? "clickable" : ""}`}
      onClick={onClick}
      disabled={!onClick}
      aria-label={cardLabel(card)}
    >
      <span className="corner">
        {rankLabel(card)}
        <br />
        {SUIT_SYMBOL[card[1]]}
      </span>
      <span className="pip">{SUIT_SYMBOL[card[1]]}</span>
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
