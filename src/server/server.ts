import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { ZodError } from "zod";
import { loadDotEnv } from "../env.js";
import { buildOfflineDeps } from "../pipeline/deps.js";
import { JsonFileNotifyState } from "../notify/state.js";
import { buildNotifier, vapidPublicKey } from "../notify/build-notifier.js";
import { sendDigestIfDue, sendDigestNow } from "../notify/notify.js";
import { digestHourFrom } from "../notify/schedule.js";
import { PushSubscriptionJson } from "../notify/types.js";
import { HOST, allowedOrigin, isAuthorized, resolveApiToken } from "./auth.js";
import { createMvpRuntime, type MvpRuntime } from "../mvp/runtime.js";
import { MvpError } from "../mvp/types.js";

// Minimal API the connector-neutral PWA reads from.
// Routes:
//   GET  /api/push/key        → VAPID public key, or null when push isn't configured (T8)
//   POST /api/push/subscribe  → store a browser push subscription (T8)
//   POST /api/push/unsubscribe→ drop a subscription by endpoint (T8)
//   POST /api/digest          → send the daily digest now (T8 manual trigger)
//   GET  /api/mvp/bootstrap   → neutral sources + current generated workspace
//   POST /api/mvp/generate    → structured intent → versioned AppSpec workspace
//   POST /api/mvp/action/*    → preview, then execute a registered mock action
// The Vite dev server proxies /api here, so no CORS config is needed in dev; we
// still send permissive headers for standalone use.

// Everything the request handler needs, injected so tests can drive it with
// fakes and a fixed token instead of external service wiring.
export interface HandlerCtx {
  notifyDeps: {
    store: ReturnType<typeof buildOfflineDeps>["store"];
    state: JsonFileNotifyState;
    notifier: ReturnType<typeof buildNotifier>;
  };
  token: string;
  origin: string;
  mvp: MvpRuntime;
}

// Build the local process context. Real app connections are owned by Composio.
export function buildCtx(): HandlerCtx {
  const deps = buildOfflineDeps();
  // T8 notify: subscriptions + already-pushed ids live in their own small state
  // file; the notifier is real Web Push only when VAPID keys are configured.
  const notifyState = new JsonFileNotifyState("data/notify.json");
  const notifier = buildNotifier(notifyState);
  return {
    notifyDeps: { store: deps.store, state: notifyState, notifier },
    token: resolveApiToken(),
    origin: allowedOrigin(),
    mvp: createMvpRuntime(),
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
  const { notifyDeps } = ctx;
  cors(res, ctx.origin);
  const url = new URL(req.url ?? "/", `http://localhost`);

  // Preflight carries no Authorization header by design — answer it before the
  // auth gate, then let the real request (which does carry the token) through.
  if (req.method === "OPTIONS") return void res.writeHead(204).end();

  // Bearer gate: no valid local token, no access to workspace data or actions.
  if (!isAuthorized(req.headers.authorization, ctx.token)) {
    return sendJson(res, 401, { error: "unauthorized" });
  }

  if (req.method === "GET" && url.pathname === "/api/mvp/bootstrap") {
    return sendJson(res, 200, ctx.mvp.bootstrap());
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/generate") {
    return sendJson(res, 200, { workspace: ctx.mvp.generate(await readJson(req)) });
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/connectors/connect") {
    return sendJson(res, 200, await ctx.mvp.connect(await readJson(req)));
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/connectors/complete") {
    return sendJson(res, 200, await ctx.mvp.complete(await readJson(req)));
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/connectors/cancel") {
    return sendJson(res, 200, await ctx.mvp.cancel(await readJson(req)));
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/connectors/sync") {
    return sendJson(res, 200, await ctx.mvp.sync(await readJson(req)));
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/connectors/disconnect") {
    return sendJson(res, 200, await ctx.mvp.disconnect(await readJson(req)));
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/action/preview") {
    return sendJson(res, 200, { preview: ctx.mvp.preview(await readJson(req)) });
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/action/execute") {
    return sendJson(res, 200, ctx.mvp.execute(await readJson(req)));
  }

  if (req.method === "POST" && url.pathname === "/api/mvp/reset") {
    return sendJson(res, 200, { workspace: ctx.mvp.reset() });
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

  sendJson(res, 404, { error: "not found" });
}

function sendError(res: ServerResponse, err: unknown): void {
  if (err instanceof ZodError) {
    return sendJson(res, 400, {
      error: "invalid_request",
      message: "The request body does not match the expected connector-neutral contract.",
      issues: err.issues,
    });
  }
  if (err instanceof MvpError) {
    const status =
      err.code === "not_found"
        ? 404
        : err.code === "no_workspace" || err.code === "setup_required"
          ? 409
          : err.code === "connection_failed"
            ? 502
            : 400;
    return sendJson(res, status, { error: err.code, message: err.message });
  }
  sendJson(res, 500, { error: "server_error", message: "The request could not be completed." });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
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
export function startServer(): void {
  const ctx = buildCtx();
  const DIGEST_HOUR = digestHourFrom();
  const PORT = Number(process.env.PORT ?? "8787");

  const server = createServer(createHandler(ctx));
  server.listen(PORT, HOST, () => {
    console.log(`API on http://${HOST}:${PORT}  (GET /api/mvp/bootstrap)`);
    console.log(`Auth: local bearer token required (data/.api-token); CORS origin ${ctx.origin}`);
    const bootstrap = ctx.mvp.bootstrap();
    console.log(`MVP: connector-neutral workspace with ${bootstrap.sources.length} connected source(s) and ${bootstrap.connectors.length} catalog entries`);
    console.log(`Notify: ${vapidPublicKey() ? "web push" : "mock (set VAPID keys to enable)"}, digest at ${DIGEST_HOUR}:00`);
  });

  // Daily digest: check once a minute whether this tick crossed the digest hour.
  // The check is pure and cheap; the send happens at most once per day.
  const digestTimer = setInterval(() => {
    sendDigestIfDue(ctx.notifyDeps, DIGEST_HOUR).catch((err) => console.error("digest failed:", err));
  }, 60_000);
  digestTimer.unref(); // never keep the process alive just for the timer
}

function main(): void {
  loadDotEnv();
  startServer();
}

// tsx runs this file directly; vitest imports it. Only boot in the former.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
