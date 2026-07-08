import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { loadDotEnv } from "../env.js";
import { buildDeps } from "../pipeline/deps.js";
import { createSyncWorker, schedulePeriodicReconcile, type SyncWorker } from "../pipeline/sync.js";
import { GmailAuthError } from "../ingest/gmail/errors.js";
import { buildGenerator } from "../viewspec/build-generator.js";
import { buildWriter } from "../actions/build-writer.js";
import { ActionError, ActionRequest, applyAction } from "../actions/apply.js";
import { JsonFileNotifyState } from "../notify/state.js";
import { buildNotifier, vapidPublicKey } from "../notify/build-notifier.js";
import { pushNewActions, sendDigestIfDue, sendDigestNow } from "../notify/notify.js";
import { digestHourFrom } from "../notify/schedule.js";
import { PushSubscriptionJson } from "../notify/types.js";
import { HOST, allowedOrigin, isAuthorized, resolveApiToken } from "./auth.js";
import type { ClassifiedEmail } from "../spine/types.js";

// Minimal API the PWA reads from (design: the app renders the classified spine).
// Routes:
//   GET  /api/emails          → the current spine snapshot
//   POST /api/sync            → pull + classify new mail, then return the counts
//   POST /api/viewspec        → NL instruction → generated view-spec (T6, LLM long tail)
//   POST /api/action          → archive/done/snooze a queued email (T7 write-back)
//   GET  /api/push/key        → VAPID public key, or null when push isn't configured (T8)
//   POST /api/push/subscribe  → store a browser push subscription (T8)
//   POST /api/push/unsubscribe→ drop a subscription by endpoint (T8)
//   POST /api/digest          → send the daily digest now (T8 manual trigger)
// The Vite dev server proxies /api here, so no CORS config is needed in dev; we
// still send permissive headers for standalone use.

// Everything the request handler needs, injected so tests can drive it with
// fakes and a fixed token instead of the real Gmail/Claude wiring.
export interface HandlerCtx {
  deps: ReturnType<typeof buildDeps>;
  syncWorker: SyncWorker;
  generator: ReturnType<typeof buildGenerator>;
  writer: ReturnType<typeof buildWriter>;
  notifyDeps: {
    store: ReturnType<typeof buildDeps>["store"];
    state: JsonFileNotifyState;
    notifier: ReturnType<typeof buildNotifier>;
  };
  token: string;
  origin: string;
}

// Build the real process context from env (Gmail + Claude + file stores).
function buildCtx(): HandlerCtx {
  const deps = buildDeps();
  const syncWorker = createSyncWorker(deps, {
    // T-S seam: vendors whose incremental APIs miss deletes (HubSpot) plug a
    // full-pull reconcile here. Gmail keeps the no-op hook until its connector
    // is generalized onto the same item store.
    reconcile: async () => ({ checked: deps.store.all().length, removed: 0 }),
  });
  // One generator for the process. Claude when an API key is present; the
  // keyless mock otherwise, so the endpoint still reshapes common instructions.
  const generator = buildGenerator();
  // Gmail writer for T7 actions. Real when a refresh token is present, else a
  // no-op mock (see buildWriter) so local dogfooding never mutates a mailbox.
  const writer = buildWriter();
  // T8 notify: subscriptions + already-pushed ids live in their own small state
  // file; the notifier is real Web Push only when VAPID keys are configured.
  const notifyState = new JsonFileNotifyState("data/notify.json");
  const notifier = buildNotifier(notifyState);
  return {
    deps,
    syncWorker,
    generator,
    writer,
    notifyDeps: { store: deps.store, state: notifyState, notifier },
    token: resolveApiToken(),
    origin: allowedOrigin(),
  };
}

// The HTTP request handler as a pure function of its context. Exported for tests
// so unauthenticated-access assertions run without touching a real mailbox.
export function createHandler(ctx: HandlerCtx) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    void handle(ctx, req, res).catch((err) => sendError(res, err));
  };
}

async function handle(ctx: HandlerCtx, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { deps, syncWorker, generator, writer, notifyDeps } = ctx;
  cors(res, ctx.origin);
  const url = new URL(req.url ?? "/", `http://localhost`);

  // Preflight carries no Authorization header by design — answer it before the
  // auth gate, then let the real request (which does carry the token) through.
  if (req.method === "OPTIONS") return void res.writeHead(204).end();

  // Bearer gate: no valid local token, no access to mail or actions.
  if (!isAuthorized(req.headers.authorization, ctx.token)) {
    return sendJson(res, 401, { error: "unauthorized" });
  }

  if (req.method === "GET" && url.pathname === "/api/emails") {
    const page = paginateEmails(deps.store.all(), url.searchParams);
    if (!page.ok) return sendJson(res, 400, { error: "bad pagination" });
    return sendJson(res, 200, {
      emails: page.emails,
      cursor: deps.store.cursor() ?? null,
      syncedAt: deps.store.syncedAt() ?? null,
      page: page.page,
    });
  }

  if (req.method === "GET" && url.pathname === "/api/sync/status") {
    return sendJson(res, 200, syncWorker.status());
  }

  if (req.method === "POST" && url.pathname === "/api/sync") {
    const run = syncWorker.start("manual");
    const result = await run.result;
    // Instant channel: buzz for any newly classified high-confidence action.
    // Notify failures propagate as a 500 only if the notifier itself throws;
    // WebPushNotifier swallows per-endpoint delivery errors by design.
    const notified = run.joined ? 0 : await pushNewActions(notifyDeps);
    return sendJson(res, 200, {
      fetched: result.fetched,
      added: result.added,
      notified,
      total: deps.store.all().length,
      joined: run.joined,
      status: syncWorker.status(),
    });
  }

  if (req.method === "GET" && url.pathname === "/api/push/key") {
    return sendJson(res, 200, { key: vapidPublicKey() });
  }

  if (req.method === "POST" && url.pathname === "/api/push/subscribe") {
    const parsed = PushSubscriptionJson.safeParse(await readJson(req));
    if (!parsed.success) return sendJson(res, 400, { error: "bad subscription" });
    const added = notifyDeps.state.addSubscription(parsed.data);
    return sendJson(res, 200, { added });
  }

  if (req.method === "POST" && url.pathname === "/api/push/unsubscribe") {
    const body = (await readJson(req)) as { endpoint?: unknown } | null;
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
    if (!endpoint) return sendJson(res, 400, { error: "endpoint required" });
    return sendJson(res, 200, { removed: notifyDeps.state.removeSubscription(endpoint) });
  }

  if (req.method === "POST" && url.pathname === "/api/digest") {
    const digest = await sendDigestNow(notifyDeps);
    return sendJson(res, 200, { digest });
  }

  if (req.method === "POST" && url.pathname === "/api/viewspec") {
    const body = (await readJson(req)) as { instruction?: unknown } | null;
    const instruction = typeof body?.instruction === "string" ? body.instruction.trim() : "";
    if (!instruction) return sendJson(res, 400, { error: "instruction required" });
    // null = "couldn't build that view" → client keeps the current view.
    const spec = await generator.generate(instruction);
    return sendJson(res, 200, { spec });
  }

  if (req.method === "POST" && url.pathname === "/api/action") {
    const parsed = ActionRequest.safeParse(await readJson(req));
    if (!parsed.success) return sendJson(res, 400, { error: "bad action request" });
    const result = await applyAction({ store: deps.store, writer }, parsed.data);
    return sendJson(res, 200, result);
  }

  sendJson(res, 404, { error: "not found" });
}

function sendError(res: ServerResponse, err: unknown): void {
  if (err instanceof GmailAuthError) {
    return sendJson(res, 401, { error: "reauth", message: "Reconnect Gmail (run npm run gmail:auth)." });
  }
  if (err instanceof ActionError && err.code === "not_found") {
    return sendJson(res, 404, { error: "not_found", message: err.message });
  }
  sendJson(res, 500, { error: "server_error", message: err instanceof Error ? err.message : String(err) });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

interface EmailPage {
  total: number;
  limit: number | null;
  offset: number;
  hasMore: boolean;
  nextOffset: number | null;
}

type PaginatedEmails =
  | { ok: true; emails: ClassifiedEmail[]; page: EmailPage }
  | { ok: false };

function paginateEmails(emails: ClassifiedEmail[], params: URLSearchParams): PaginatedEmails {
  const limit = intParam(params, "limit");
  const offset = intParam(params, "offset");
  if (limit === "bad" || offset === "bad") return { ok: false };
  if (limit != null && limit < 1) return { ok: false };

  const start = offset ?? 0;
  const end = limit == null ? undefined : start + limit;
  const pageEmails = emails.slice(start, end);
  const nextOffset = start + pageEmails.length;
  const hasMore = nextOffset < emails.length;
  return {
    ok: true,
    emails: pageEmails,
    page: {
      total: emails.length,
      limit,
      offset: start,
      hasMore,
      nextOffset: hasMore ? nextOffset : null,
    },
  };
}

function intParam(params: URLSearchParams, name: string): number | null | "bad" {
  const raw = params.get(name);
  if (raw == null) return null;
  if (!/^\d+$/.test(raw)) return "bad";
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : "bad";
}

// Read a JSON request body, capped so a runaway payload can't exhaust memory.
async function readJson(req: IncomingMessage): Promise<unknown> {
  const MAX = 8 * 1024;
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX) throw new Error("request body too large");
  }
  if (!raw) return null;
  return JSON.parse(raw);
}

// CORS locked to the single dev origin (no `*`), so a page on any other origin
// can't read this API from the user's browser. `vary: origin` keeps caches from
// serving these headers to the wrong origin.
function cors(res: ServerResponse, origin: string): void {
  res.setHeader("access-control-allow-origin", origin);
  res.setHeader("vary", "origin");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type, authorization");
}

// Boot the real server unless imported (e.g. by tests), which only want the
// handler factory.
function main(): void {
  loadDotEnv();
  const ctx = buildCtx();
  const DIGEST_HOUR = digestHourFrom();
  const PORT = Number(process.env.PORT ?? "8787");
  const RECONCILE_INTERVAL_MS = envPositiveInt("SYNC_RECONCILE_INTERVAL_MS");

  const server = createServer(createHandler(ctx));
  server.listen(PORT, HOST, () => {
    console.log(`API on http://${HOST}:${PORT}  (GET /api/emails, POST /api/sync)`);
    console.log(`Auth: local bearer token required (data/.api-token); CORS origin ${ctx.origin}`);
    console.log(`Store: ${ctx.deps.store.all().length} email(s) loaded from data/spine.json`);
    console.log(`Notify: ${vapidPublicKey() ? "web push" : "mock (set VAPID keys to enable)"}, digest at ${DIGEST_HOUR}:00`);
    void ctx.syncWorker.start("connect").result.catch((err) => console.error("initial sync failed:", errorLogMessage(err)));
  });

  // Daily digest: check once a minute whether this tick crossed the digest hour.
  // The check is pure and cheap; the send happens at most once per day.
  const digestTimer = setInterval(() => {
    sendDigestIfDue(ctx.notifyDeps, DIGEST_HOUR).catch((err) => console.error("digest failed:", err));
  }, 60_000);
  digestTimer.unref(); // never keep the process alive just for the timer

  if (RECONCILE_INTERVAL_MS) {
    schedulePeriodicReconcile(ctx.syncWorker, {
      intervalMs: RECONCILE_INTERVAL_MS,
      onError: (err) => console.error("reconcile sync failed:", errorLogMessage(err)),
    });
  }
}

function envPositiveInt(name: string): number | null {
  const parsed = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function errorLogMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// tsx runs this file directly; vitest imports it. Only boot in the former.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
