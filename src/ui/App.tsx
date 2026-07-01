import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClassifiedEmail } from "../spine/types.js";
import { buildInbox } from "./state.js";
import { ApiError, getEmails, postSync } from "./api.js";
import { ActionCard } from "./components/ActionCard.js";
import { EverythingElse } from "./components/EverythingElse.js";
import { NLBar } from "./components/NLBar.js";
import { EmptyState } from "./components/EmptyState.js";
import { SkeletonCard } from "./components/SkeletonCard.js";
import { StatusBanner } from "./components/StatusBanner.js";

// App shell. Reads the classified spine from the API (npm run server), triages
// it into the queue + escape hatch, and lets the user pull new mail (POST
// /api/sync). Gmail auth loss (401) surfaces the reconnect banner rather than
// stale silence.
type Status = "loading" | "reconnect" | "error" | "ready";

export function App() {
  const [status, setStatus] = useState<Status>("loading");
  const [emails, setEmails] = useState<ClassifiedEmail[]>([]);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [nlNote, setNlNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getEmails();
      setEmails(data.emails);
      setSyncedAt(data.syncedAt);
      setStatus("ready");
    } catch (err) {
      setStatus(err instanceof ApiError && err.status === 401 ? "reconnect" : "error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    setNlNote(null);
    try {
      await postSync();
      await load();
    } catch (err) {
      setStatus(err instanceof ApiError && err.status === 401 ? "reconnect" : "error");
    } finally {
      setSyncing(false);
    }
  }

  const inbox = useMemo(() => buildInbox(emails), [emails]);

  // Optimistic local removal — real Gmail write-back (archive/snooze) is T7.
  function resolve(id: string) {
    setEmails((prev) => prev.filter((e) => e.id !== id));
  }

  function onInstruction(_text: string) {
    // View-spec generation is T6; keep the current view and say so, never blank.
    setNlNote("Couldn't build that view yet — showing your action queue.");
  }

  const neverSynced = status === "ready" && emails.length === 0 && !syncedAt;

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="topbar__title">Triage</h1>
        <button className="topbar__sim" onClick={sync} disabled={syncing || status === "loading"}>
          {syncing ? "Syncing…" : "Sync inbox"}
        </button>
      </header>

      <NLBar onInstruction={onInstruction} />
      {nlNote && (
        <p className="nlnote" role="status">
          {nlNote}
          <button className="nlnote__x" aria-label="Dismiss" onClick={() => setNlNote(null)}>
            ×
          </button>
        </p>
      )}

      {status === "reconnect" && <StatusBanner onReconnect={() => void load()} />}
      {status === "error" && (
        <div className="banner" role="alert">
          <span className="banner__text">Couldn't reach the sync service. Is `npm run server` running?</span>
          <button className="banner__btn" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}

      <main className="queue">
        {status === "loading" ? (
          <>
            <p className="queue__loading">Reading your inbox…</p>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : neverSynced ? (
          <div className="empty" role="status">
            <div className="empty__check" aria-hidden="true">
              ✉
            </div>
            <h2 className="empty__title">Nothing synced yet</h2>
            <p className="empty__sub">Tap “Sync inbox” to pull and triage your Gmail.</p>
          </div>
        ) : inbox.queue.length === 0 && status === "ready" ? (
          <EmptyState />
        ) : (
          inbox.queue.map((email) => (
            <ActionCard key={email.id} email={email} onDone={resolve} onSnooze={resolve} onOpen={() => {}} />
          ))
        )}
      </main>

      {status === "ready" && <EverythingElse emails={inbox.everythingElse} />}
    </div>
  );
}
