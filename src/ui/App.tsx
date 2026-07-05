import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { HUBSPOT_WRITE_ACTIONS } from "../connectors/hubspot/executors.js";
import { compileInterview } from "../elicit/compile.js";
import { MockInterviewAgent, safeFollowUp } from "../elicit/agent.js";
import { HUBSPOT_STUB_TREE } from "../elicit/question-tree.js";
import { answerStep, createInterviewSession, skipStep } from "../elicit/session.js";
import { loadAppSpec, loadInterviewSession, loadOverlay, saveAppSpec, saveInterviewSession, saveOverlay } from "../elicit/persistence.js";
import { mockRefinement } from "../appspec/refine.js";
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
import { GeneratedAppShell } from "./components/GeneratedAppShell.js";
import { InterviewPanel } from "./components/InterviewPanel.js";
import { NLBar } from "./components/NLBar.js";
import { EmptyState } from "./components/EmptyState.js";
import { NotifyBell } from "./components/NotifyBell.js";
import { SkeletonCard } from "./components/SkeletonCard.js";
import { StatusBanner } from "./components/StatusBanner.js";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle } from "@/components/ui/alert";

// Deterministic, keyless generator reshapes the inbox instantly in the browser
// for common instructions. The server-side ClaudeGenerator (T6) takes over the
// long tail; this proves the malleable loop end to end with no round trip.
const generator = new MockGenerator();
const interviewAgent = new MockInterviewAgent();
type ActiveApp = "gmail" | "hubspot";

// App shell — web-first (design reversal 2026-07-01): a wide centered layout
// where the action queue and the "Everything else" escape hatch sit side by
// side on desktop and stack on small screens. Reads the classified spine from
// the API (npm run server), lets the user pull new mail (POST /api/sync), and
// surfaces Gmail auth loss (401) as a reconnect banner rather than stale silence.
type Status = "loading" | "reconnect" | "error" | "ready";

export function App() {
  const [status, setStatus] = useState<Status>("loading");
  const [emails, setEmails] = useState<ClassifiedEmail[]>([]);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [nlNote, setNlNote] = useState<string | null>(null);
  const [agentNote, setAgentNote] = useState<string | null>(null);
  // Active generated view; null => the default action queue. Restored from
  // localStorage so a reshaped inbox survives a reload (T6 cache).
  const [viewSpec, setViewSpec] = useState<ViewSpec | null>(() => loadViewSpec());
  // Transient message when a write action fails and we roll back.
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeApp, setActiveApp] = useState<ActiveApp>("gmail");
  const [interviewSession, setInterviewSession] = useState(() =>
    loadInterviewSession("hubspot") ?? createInterviewSession(HUBSPOT_STUB_TREE, { mode: "agent" }),
  );
  const [hubspotBuilt, setHubspotBuilt] = useState(() => loadAppSpec("hubspot") !== null);
  const [hubspotOverlay, setHubspotOverlay] = useState(() => loadOverlay("hubspot"));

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
  const hubspotApp = useMemo(
    () => compileInterview(HUBSPOT_STUB_TREE, interviewSession, hubspotOverlay),
    [interviewSession, hubspotOverlay],
  );

  useEffect(() => {
    if (hubspotBuilt) saveAppSpec(hubspotApp.spec);
  }, [hubspotApp.spec, hubspotBuilt]);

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

  async function answerInterview(stepId: string, value: string | string[]) {
    const step = HUBSPOT_STUB_TREE.steps.find((s) => s.id === stepId);
    const next = answerStep(interviewSession, stepId, value);
    setInterviewSession(next);
    saveInterviewSession(next);
    if (!step) return;
    const raw = Array.isArray(value) ? value.join(", ") : value;
    const followUp = await safeFollowUp(interviewAgent, step, raw, next);
    setAgentNote(followUp?.prompt ?? null);
  }

  function skipInterview(stepId: string) {
    const next = skipStep(interviewSession, stepId);
    setInterviewSession(next);
    saveInterviewSession(next);
    setAgentNote(null);
  }

  function buildHubSpotApp() {
    setHubspotBuilt(true);
    saveAppSpec(hubspotApp.spec);
    setNlNote("HubSpot app built from the interview.");
  }

  function refineHubSpotApp(text: string, activeViewId: string) {
    const op = mockRefinement(text, hubspotApp.spec, activeViewId);
    if (!op) {
      setNlNote("Couldn't map that refinement yet.");
      return;
    }
    const next = [...hubspotOverlay, op];
    setHubspotOverlay(next);
    saveOverlay("hubspot", next);
    setNlNote(null);
  }

  function reviseHubSpotApp() {
    setHubspotBuilt(false);
    setNlNote(null);
    setAgentNote(null);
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
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 lg:px-8">
          <div className="flex shrink-0 items-center gap-3">
            <h1 className="text-xl font-bold tracking-tight">Morphic</h1>
            <div className="flex rounded-md border bg-card p-1" aria-label="App switcher">
              <Button
                variant={activeApp === "gmail" ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveApp("gmail")}
              >
                Gmail
              </Button>
              <Button
                variant={activeApp === "hubspot" ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveApp("hubspot")}
              >
                HubSpot
              </Button>
            </div>
          </div>
          {activeApp === "gmail" && (
            <div className="flex min-w-0 flex-1 justify-center px-2 max-md:hidden">
              <div className="w-full max-w-xl">
                <NLBar onInstruction={onInstruction} />
              </div>
            </div>
          )}
          <div className="flex shrink-0 items-center gap-2">
            <NotifyBell />
            <Button
              variant="outline"
              className="rounded-full"
              onClick={sync}
              disabled={syncing || status === "loading"}
            >
              <RefreshCw className={syncing ? "animate-spin" : undefined} aria-hidden="true" />
              {syncing ? "Syncing…" : "Sync inbox"}
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-12 pt-4 lg:px-8">
        {/* On small screens the reshape bar drops below the header. */}
        {activeApp === "gmail" && (
          <div className="mb-3 md:hidden">
            <NLBar onInstruction={onInstruction} />
          </div>
        )}

        {nlNote && (
          <Alert role="status" className="mb-3 flex items-center justify-between">
            <AlertTitle className="m-0 font-normal text-muted-foreground">{nlNote}</AlertTitle>
            <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => setNlNote(null)}>
              <X aria-hidden="true" />
            </Button>
          </Alert>
        )}

        {actionError && (
          <Alert role="alert" className="mb-3 flex items-center justify-between border-red-200 bg-red-50 text-red-700">
            <AlertTitle className="m-0">{actionError}</AlertTitle>
            <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => setActionError(null)}>
              <X aria-hidden="true" />
            </Button>
          </Alert>
        )}

        {status === "reconnect" && (
          <div className="mb-3">
            <StatusBanner onReconnect={() => void load()} />
          </div>
        )}
        {status === "error" && (
          <Alert role="alert" className="mb-3 flex items-center justify-between">
            <AlertTitle className="m-0">Couldn't reach the sync service. Is `npm run server` running?</AlertTitle>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </Alert>
        )}

        {activeApp === "hubspot" ? (
          hubspotBuilt ? (
            <GeneratedAppShell
              spec={hubspotApp.spec}
              emails={visible}
              actionDefs={HUBSPOT_WRITE_ACTIONS}
              failedViews={hubspotApp.failedViews}
              overlayDrops={hubspotApp.overlayDrops}
              onRefine={refineHubSpotApp}
              onRevise={reviseHubSpotApp}
            />
          ) : (
            <InterviewPanel
              tree={HUBSPOT_STUB_TREE}
              session={interviewSession}
              preview={hubspotApp.spec}
              agentNote={agentNote}
              onAnswer={(stepId, value) => void answerInterview(stepId, value)}
              onSkip={skipInterview}
              onBuild={buildHubSpotApp}
            />
          )
        ) : view && status === "ready" ? (
          <main>
            <CustomView
              view={view}
              onDone={(id) => void act(id, "done")}
              onSnooze={(id) => void act(id, "snooze")}
              onOpen={openEmail}
              onBackToQueue={backToQueue}
            />
          </main>
        ) : (
          <div className="gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
            <main className="flex flex-col gap-3">
              {status === "loading" ? (
                <>
                  <p className="text-sm text-muted-foreground">Reading your inbox…</p>
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </>
              ) : neverSynced ? (
                <div className="flex flex-col items-center gap-2 py-16 text-center" role="status">
                  <div
                    className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-xl"
                    aria-hidden="true"
                  >
                    ✉
                  </div>
                  <h2 className="text-lg font-semibold">Nothing synced yet</h2>
                  <p className="text-sm text-muted-foreground">Tap “Sync inbox” to pull and triage your Gmail.</p>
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

            {status === "ready" && (
              <aside className="mt-6 lg:mt-0" aria-label="Everything else">
                <EverythingElse emails={inbox.everythingElse} />
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// User-facing verb for a failed action's error line.
function verb(kind: ActionKind): string {
  if (kind === "snooze") return "snooze";
  if (kind === "archive") return "archive";
  return "finish";
}
