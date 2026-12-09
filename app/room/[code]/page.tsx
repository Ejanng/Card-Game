"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BlackjackTable } from "@/components/BlackjackTable";
import { PusoyTable } from "@/components/PusoyTable";
import { Rules } from "@/components/Rules";
import { TongitsTable } from "@/components/TongitsTable";
import { RoomView, tokenKey, useRoom } from "@/components/useRoom";

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const code = String(params.code).toUpperCase();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setToken(localStorage.getItem(tokenKey(code)));
    setReady(true);
  }, [code]);

  if (!ready) return null;
  if (!token) return <JoinForm code={code} onJoined={setToken} />;
  return <Room code={code} token={token} onReset={() => setToken(null)} />;
}

function JoinForm({ code, onJoined }: { code: string; onJoined: (t: string) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(localStorage.getItem("cardnight:name") ?? ""), []);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      localStorage.setItem("cardnight:name", name.trim());
      localStorage.setItem(tokenKey(code), data.token);
      onJoined(data.token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="home">
      <h1>Join room {code}</h1>
      <form onSubmit={join} className="join-col">
        <label className="field">
          <span>Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoFocus />
        </label>
        <button className="btn primary" disabled={busy}>
          Join table
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      <p>
        <Link href="/">← Back</Link>
      </p>
    </main>
  );
}

function Room({ code, token, onReset }: { code: string; token: string; onReset: () => void }) {
  const router = useRouter();
  const { view, error, setError, fatal, busy, act } = useRoom(code, token);
  const [showRules, setShowRules] = useState(false);
  const [showSide, setShowSide] = useState(false);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error, setError]);

  if (fatal) {
    const notMember = fatal.includes("not in this room");
    return (
      <main className="home">
        <h1>{notMember ? "You're not at this table" : "Hmm…"}</h1>
        <p>{fatal}</p>
        {notMember ? (
          <button
            className="btn primary"
            onClick={() => {
              localStorage.removeItem(tokenKey(code));
              onReset();
            }}
          >
            Join again
          </button>
        ) : (
          <Link className="btn primary" href="/">
            Home
          </Link>
        )}
      </main>
    );
  }
  if (!view) return <main className="home"><p>Loading table…</p></main>;

  const props = { view, act, busy };
  const inLobby = view.state === null;

  const landscape = view.game === "tongits";
  return (
    <div className={`room ${landscape ? "force-landscape" : ""}`}>
      <header className="topbar">
        <Link href="/" className="logo">🃏</Link>
        <div className="room-title">
          <strong>{view.title}</strong>
          <span className="code-pill" title="Room code">{view.code}</span>
        </div>
        <div className="top-actions">
          {landscape && <FullscreenButton />}
          <button className="btn small" onClick={() => setShowRules(true)}>Rules</button>
          <button className="btn small side-toggle" onClick={() => setShowSide((s) => !s)}>
            Players & chat {view.chat.length > 0 && "💬"}
          </button>
        </div>
      </header>

      <div className="room-body">
        <main className="table-area">
          {inLobby ? (
            <Lobby view={view} act={act} busy={busy} />
          ) : view.game === "tongits" ? (
            <TongitsTable {...props} />
          ) : view.game === "pusoy" ? (
            <PusoyTable {...props} />
          ) : (
            <BlackjackTable {...props} />
          )}
        </main>
        <aside className={`sidebar ${showSide ? "open" : ""}`}>
          <Players view={view} act={act} onLeave={async () => {
            if (!confirm("Leave this table?")) return;
            if (await act({ type: "leave" })) {
              localStorage.removeItem(tokenKey(code));
              router.push("/");
            }
          }} />
          <Chat view={view} act={act} />
        </aside>
      </div>

      {error && <div className="toast" onClick={() => setError(null)}>{error}</div>}
      {showRules && <Rules game={view.game} onClose={() => setShowRules(false)} />}
    </div>
  );
}

/** Fullscreen + landscape lock where the browser allows it (Android). Elsewhere the CSS rotates the page. */
function FullscreenButton() {
  return (
    <button
      className="btn small"
      title="Fullscreen"
      onClick={async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else {
            await document.documentElement.requestFullscreen();
            await (screen.orientation as any)?.lock?.("landscape");
          }
        } catch {
          /* not supported (e.g. iPhone) — the page still rotates itself */
        }
      }}
    >
      ⛶
    </button>
  );
}

function ShareBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/room/${code}` : "";
  return (
    <div className="share">
      <p>Send this link to your friends:</p>
      <div className="share-row">
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
        <button
          className="btn"
          onClick={() => {
            navigator.clipboard?.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <p className="muted">
        Or they can enter code <strong>{code}</strong> on the home page.
      </p>
    </div>
  );
}

function Lobby({ view, act, busy }: { view: RoomView; act: (a: any) => Promise<boolean>; busy: boolean }) {
  const isHost = view.me === view.hostId;
  const n = view.players.length;
  const host = view.players.find((p) => p.id === view.hostId);
  return (
    <div className="lobby panel">
      <h2>Waiting for players</h2>
      <ShareBox code={view.code} />
      <p>
        {n} player{n === 1 ? "" : "s"} here. {view.title} needs {view.minPlayers}–{view.maxPlayers}.
        {n > view.maxPlayers && ` The first ${view.maxPlayers} to join will play; others watch.`}
      </p>
      {isHost ? (
        <button className="btn primary big" disabled={busy || n < view.minPlayers} onClick={() => act({ type: "start" })}>
          {n < view.minPlayers ? `Waiting for ${view.minPlayers - n} more…` : "Deal the cards"}
        </button>
      ) : (
        <p className="muted">Waiting for {host?.name ?? "the host"} to start…</p>
      )}
    </div>
  );
}

function Players({ view, act, onLeave }: { view: RoomView; act: (a: any) => Promise<boolean>; onLeave: () => void }) {
  const isHost = view.me === view.hostId;
  const me = view.players.find((p) => p.id === view.me);
  return (
    <section className="panel players">
      <h3>Players</h3>
      <ul>
        {view.players.map((p) => (
          <li key={p.id} className={p.id === view.me ? "me" : ""}>
            <span>
              {p.id === view.hostId && <span title="Host">👑 </span>}
              {p.name}
              {p.id === view.me && " (you)"}
            </span>
            <span className="chips">🪙 {p.chips}</span>
            {isHost && p.id !== view.me && (
              <button
                className="link danger"
                onClick={() => confirm(`Remove ${p.name} from the table?`) && act({ type: "kick", playerId: p.id })}
              >
                remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="row">
        {me && me.chips < 100 && (
          <button className="btn small" onClick={() => act({ type: "rebuy" })}>
            Reset my chips
          </button>
        )}
        <button className="btn small" onClick={onLeave}>
          Leave table
        </button>
      </div>
    </section>
  );
}

function Chat({ view, act }: { view: RoomView; act: (a: any) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo(0, listRef.current.scrollHeight);
  }, [view.chat.length]);
  return (
    <section className="panel chat">
      <h3>Chat</h3>
      <div className="chat-list" ref={listRef}>
        {view.chat.map((m) =>
          m.from === null ? (
            <div key={m.id} className="sys">{m.text}</div>
          ) : (
            <div key={m.id}>
              <strong>{m.name}:</strong> {m.text}
            </div>
          )
        )}
      </div>
      <form
        className="chat-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          if (await act({ type: "chat", text })) setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Say something…" />
        <button className="btn small">Send</button>
      </form>
    </section>
  );
}
