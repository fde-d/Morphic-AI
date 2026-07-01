import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClassifiedEmail } from "../spine/types.js";
import { isSnoozed } from "../spine/types.js";
import { buildInbox } from "./state.js";
import { ApiError, getEmails, postAction, postSync, postViewSpec, type ActionKind } from "./api.js";
import { applyViewSpec } from "../viewspec/apply.js";
import { MockGenerator } from "../viewspec/mock-generator.js";
import type { ViewSpec } from "../viewspec/types.js";
import { clearViewSpec, loadViewSpec, saveViewSpec } from "./view-persistence.js";
import { ActionCard } from "./components/ActionCard.js";
import { CustomView } from "./components/CustomView.js";
import { EverythingElse } from "./components/EverythingElse.js";
import { NLBar } from "./components/NLBar.js";
import { EmptyState } from "./components/EmptyState.js";
import { SkeletonCard } from "./components/SkeletonCard.js";
import { StatusBanner } from "./components/StatusBanner.js";

// Deterministic, keyless generator reshapes the inbox instantly in the browser
// for common instructions. The server-side ClaudeGenerator (T6) will take over
// the long tail; this proves the malleable loop end to end with no round trip.
const generator = new MockGenerator();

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
  // Active generated view; null => the default action queue. Restored from
  // localStorage so a reshaped inbox survives a reload (T6 cache).
  const [viewSpec, setViewSpec] = useState<ViewSpec | null>(() => loadViewSpec());
  // Transient message when a write action fails and we roll back.
  const [actionError, setActionError] = useState<string | null>(null);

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

  // Snoozed emails are hidden from every view until they come due (T7); they
  // re-appear on their own once snoozedUntil passes.
  const visible = useMemo(() => emails.filter((e) => !isSnoozed(e)), [emails]);
  const inbox = useMemo(() => buildInbox(visible), [visible]);
  // The generated view, recomputed as mail/spec change. Only used when a spec
  // is active; the default queue path is untouched.
  const view = useMemo(
    () => (viewSpec ? applyViewSpec(viewSpec, visible) : null),
    [viewSpec, visible],
  );

  // Write action with optimistic UI: hide the card immediately, then reconcile.
  // done/archive write back to Gmail; snooze is spine-only. On failure we put the
  // email back and surface why, so nothing silently vanishes (design T7).
  async function act(id: string, kind: ActionKind) {
    const target = emails.find((e) => e.id === id);
    setActionError(null);
    setEmails((prev) => prev.filter((e) => e.id !== id));
    try {
      const result = await postAction(id, kind);
      // Snooze keeps the email in the spine; re-insert it carrying snoozedUntil
      // so `visible` filters it out until it comes due (rather than dropping it).
      if (kind === "snooze" && target) {
        setEmails((prev) => [...prev, { ...target, snoozedUntil: result.snoozedUntil }]);
      }
    } catch (err) {
      if (target) setEmails((prev) => [...prev, target]); // roll back
      if (err instanceof ApiError && err.status === 401) setStatus("reconnect");
      else setActionError(`Couldn't ${verb(kind)} that email — try again.`);
    }
  }

  // Open the thread in Gmail (no write scope needed).
  function openEmail(id: string) {
    const email = emails.find((e) => e.id === id);
    if (email) window.open(`https://mail.google.com/mail/#all/${email.threadId}`, "_blank", "noopener");
  }

  // Apply and persist a generated view so it survives a reload (T6 cache).
  function applySpec(spec: ViewSpec) {
    setViewSpec(spec);
    saveViewSpec(spec);
    setNlNote(null);
  }

  async function onInstruction(text: string) {
    // Mock first: common instructions reshape instantly with no round trip.
    const local = await generator.generate(text);
    if (local) {
      applySpec(local);
      return;
    }
    // Long tail: ask the server LLM (T6). Show progress so the tap feels alive.
    setNlNote("Building your view…");
    try {
      const spec = await postViewSpec(text);
      if (spec) {
        applySpec(spec);
      } else {
        // Couldn't map the instruction to a view — keep the current one, say so,
        // never blank the screen (design decision 4).
        setNlNote("Couldn't build that view — showing your action queue.");
      }
    } catch {
      setNlNote("Couldn't build that view — showing your action queue.");
    }
  }

  function backToQueue() {
    setViewSpec(null);
    clearViewSpec();
    setNlNote(null);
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

      {actionError && (
        <p className="nlnote nlnote--warn" role="alert">
          {actionError}
          <button className="nlnote__x" aria-label="Dismiss" onClick={() => setActionError(null)}>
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
        ) : view && status === "ready" ? (
          <CustomView
            view={view}
            onDone={(id) => void act(id, "done")}
            onSnooze={(id) => void act(id, "snooze")}
            onOpen={openEmail}
            onBackToQueue={backToQueue}
          />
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
            <ActionCard
              key={email.id}
              email={email}
              onDone={(id) => void act(id, "done")}
              onSnooze={(id) => void act(id, "snooze")}
              onOpen={openEmail}
            />
          ))
        )}
      </main>

      {status === "ready" && <EverythingElse emails={inbox.everythingElse} />}
    </div>
  );
}

// User-facing verb for a failed action's error line.
function verb(kind: ActionKind): string {
  if (kind === "snooze") return "snooze";
  if (kind === "archive") return "archive";
  return "finish";
}
