"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { tokenKey } from "@/components/useRoom";

const GAMES = [
  { id: "tongits", name: "Tong-its", players: "2–3 players", emoji: "🀄" },
  { id: "pusoy", name: "Pusoy Dos", players: "2–4 players", emoji: "♦️" },
  { id: "blackjack", name: "Blackjack", players: "1–7 players vs dealer", emoji: "🂡" },
];

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);

  useEffect(() => {
    setName(localStorage.getItem("cardnight:name") ?? "");
    fetch("/api/health")
      .then((r) => r.json())
      .then((h) => setStorageWarning(h.storage === "memory" && h.production))
      .catch(() => {});
  }, []);

  function saveName() {
    const n = name.trim();
    if (!n) {
      setError("Enter your name first.");
      return null;
    }
    localStorage.setItem("cardnight:name", n);
    return n;
  }

  async function create(game: string) {
    const n = saveName();
    if (!n) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game, name: n }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      localStorage.setItem(tokenKey(data.code), data.token);
      router.push(`/room/${data.code}`);
    } catch (e) {
      setError((e as Error).message || "Couldn't create a room.");
      setBusy(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    if (!saveName()) return;
    const c = code.trim().toUpperCase();
    if (!c) return setError("Enter a room code.");
    router.push(`/room/${c}`);
  }

  return (
    <main className="home">
      <h1>🃏 Card Night</h1>
      <p className="tagline">Play cards with your friends, wherever they are.</p>

      {storageWarning && (
        <div className="error-banner">
          No database is connected, so rooms won&apos;t work reliably. Connect Upstash Redis in your Vercel project (see README).
        </div>
      )}

      <label className="field">
        <span>Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="e.g. Juan" />
      </label>

      <h2>Start a new table</h2>
      <div className="game-grid">
        {GAMES.map((g) => (
          <button key={g.id} className="game-tile" disabled={busy} onClick={() => create(g.id)}>
            <span className="emoji">{g.emoji}</span>
            <strong>{g.name}</strong>
            <small>{g.players}</small>
          </button>
        ))}
      </div>

      <h2>Join a friend</h2>
      <form className="join-row" onSubmit={join}>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ROOM CODE"
          maxLength={8}
          className="code-input"
        />
        <button className="btn primary" type="submit">
          Join
        </button>
      </form>

      {error && <p className="error">{error}</p>}
      <p className="fineprint">Play money only. Just for fun.</p>
    </main>
  );
}
