"use client";

const RULES: Record<string, { title: string; items: string[] }> = {
  tongits: {
    title: "Tong-its",
    items: [
      "2–3 players, one deck. The dealer gets 13 cards, everyone else 12. The rest is the stock.",
      "The dealer goes first and skips drawing on their first turn.",
      "On your turn, draw from the stock OR take the top discard. You can only take the discard if you drop it right away in a meld with 2+ cards from your hand.",
      "Dropping melds is optional. You can keep melds hidden in your hand. You can also sapaw (add cards) onto any dropped meld, yours or another player's, if it stays valid. End your turn by discarding 1 card.",
      "Melds: 3–4 cards of the same number, or 3+ cards in a row of the same suit. Ace is low only (A-2-3, not Q-K-A).",
      "Arrange your hand: select cards that make a valid meld and tap Group, or tap Auto. Groups are only for you. Other players can't see them.",
      "Card points: Ace = 1, 2–10 = face value, J/Q/K = 10.",
      "TONGITS: empty your hand and you win immediately.",
      "FIGHT (draw): at the start of your turn, before drawing, you can call a fight. You must have dropped a meld of your own. You can't fight if another player did sapaw on your meld since your last turn.",
      "FIGHT BACK: other players may fight back only if they dropped a meld OR hold a hidden meld in hand (four of a kind, or a straight flush of 5+ cards). Everyone else must fold. Lowest points wins. The caller loses ties.",
      "If the stock runs out, lowest points wins. Players with no dropped meld ('burned') can't win this way.",
      "Chips: each loser pays 10. Tongits pays double. Burned players pay 10 extra. Players who fight back and lose pay 10 extra.",
      "The winner deals the next round.",
      "Phones always show this game sideways. Turn your phone, or tap ⛶ for fullscreen.",
    ],
  },
  pusoy: {
    title: "Pusoy Dos",
    items: [
      "2–4 players, 13 cards each.",
      "Card ranks from low to high: 3 4 5 6 7 8 9 10 J Q K A 2. Suits from low to high: ♣ ♠ ♥ ♦.",
      "First round: whoever has the lowest card (usually 3♣) leads and must include it. After that, the last winner leads.",
      "Beat what's on the table with the same number of cards, or pass. Passing doesn't take you out of the trick.",
      "When everyone else passes, the last player who played starts a new trick with anything.",
      "Combos: single, pair, three of a kind, and 5-card hands. 5-card hands rank: straight < flush < full house < four of a kind (+1 card) < straight flush.",
      "Straights follow the rank order and don't wrap around. 3-4-5-6-7 is the lowest and J-Q-K-A-2 is the highest.",
      "Same-type hands compare by highest card (rank, then suit). Full houses and four of a kind compare by the 3 or 4 matching cards.",
      "First to empty their hand wins. Each other player pays 10 chips per card left, double if they never played a card.",
    ],
  },
  blackjack: {
    title: "Blackjack",
    items: [
      "Everyone plays against the dealer. Get closer to 21 than the dealer without going over.",
      "Number cards are worth their number, J/Q/K = 10, and an Ace = 1 or 11.",
      "Place your bet (minimum 10). Cards are dealt once everyone has bet or sat out. The host can deal early.",
      "Hit to take a card, Stand to stop. Double: double your bet, take exactly one card. Split: split two cards of equal value into two hands (up to 4 hands; split Aces get one card each).",
      "Dealer draws until 17 or more and stands on soft 17.",
      "Blackjack (Ace + 10-value card on the first two cards) pays 3:2. A win pays 1:1. A tie is a push and you get your bet back.",
      "6-deck shoe, reshuffled when it runs low.",
    ],
  },
};

export function Rules({ game, onClose }: { game: string; onClose: () => void }) {
  const r = RULES[game];
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <h2>{r.title} rules</h2>
        <ul className="rules">
          {r.items.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
        <p className="muted">Play money only. Use &quot;Reset my chips&quot; if you go broke.</p>
        <button className="btn primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
