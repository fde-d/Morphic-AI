import { useEffect, useMemo, useState } from "react";
import type { ClassifiedEmail } from "../spine/types.js";
import { buildInbox } from "./state.js";
import { demoEmails } from "./fixtures.js";
import { ActionCard } from "./components/ActionCard.js";
import { EverythingElse } from "./components/EverythingElse.js";
import { NLBar } from "./components/NLBar.js";
import { EmptyState } from "./components/EmptyState.js";
import { SkeletonCard } from "./components/SkeletonCard.js";
import { StatusBanner } from "./components/StatusBanner.js";

// Sync status drives which shell state the user sees. Real ingest (T1) will set
// these from the Gmail poller; today they are simulated so every design state
// (first sync, reconnect, caught-up) is reachable in the running app.
type Status = "loading" | "reconnect" | "ready";

export function App() {
  const [status, setStatus] = useState<Status>("loading");
  const [emails, setEmails] = useState<ClassifiedEmail[]>([]);
  const [nlNote, setNlNote] = useState<string | null>(null);

  // Simulate the first Gmail sync: skeletons briefly, then the queue.
  useEffect(() => {
    const t = setTimeout(() => {
      setEmails(demoEmails);
      setStatus("ready");
    }, 700);
    return () => clearTimeout(t);
  }, []);

  const inbox = useMemo(() => buildInbox(emails), [emails]);

  // Optimistic local removal — real Gmail write actions (archive/snooze) are T7.
  function resolve(id: string) {
    setEmails((prev) => prev.filter((e) => e.id !== id));
  }

  function onInstruction(_text: string) {
    // View-spec generation is T6; until then, keep the current view and say so.
    setNlNote("Couldn't build that view yet — showing your action queue.");
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="topbar__title">Triage</h1>
        <button
          className="topbar__sim"
          onClick={() => setStatus((s) => (s === "reconnect" ? "ready" : "reconnect"))}
          title="Demo: toggle the Gmail-disconnected state"
        >
          {status === "reconnect" ? "Connected" : "Simulate disconnect"}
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

      {status === "reconnect" && <StatusBanner onReconnect={() => setStatus("ready")} />}

      <main className="queue">
        {status === "loading" ? (
          <>
            <p className="queue__loading">Reading your inbox…</p>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : inbox.queue.length === 0 ? (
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
