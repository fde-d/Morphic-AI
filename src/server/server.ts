import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { loadDotEnv } from "../env.js";
import { buildDeps } from "../pipeline/deps.js";
import { syncOnce } from "../pipeline/sync.js";
import { GmailAuthError } from "../ingest/gmail/errors.js";
import { buildGenerator } from "../viewspec/build-generator.js";
import { buildWriter } from "../actions/build-writer.js";
import { ActionError, ActionRequest, applyAction } from "../actions/apply.js";

// Minimal API the PWA reads from (design: the app renders the classified spine).
// Routes:
//   GET  /api/emails    → the current spine snapshot
//   POST /api/sync      → pull + classify new mail, then return the counts
//   POST /api/viewspec  → NL instruction → generated view-spec (T6, LLM long tail)
//   POST /api/action    → archive/done/snooze a queued email (T7 write-back)
// The Vite dev server proxies /api here, so no CORS config is needed in dev; we
// still send permissive headers for standalone use.

loadDotEnv();
const deps = buildDeps();
// One generator for the process. Claude when an API key is present; the keyless
// mock otherwise, so the endpoint still reshapes common instructions offline.
const generator = buildGenerator();
// Gmail writer for T7 actions. Real when a refresh token is present, else a
// no-op mock (see buildWriter) so local dogfooding never mutates a mailbox.
const writer = buildWriter();
const PORT = Number(process.env.PORT ?? "8787");

const server = createServer((req, res) => {
  void handle(req, res).catch((err) => sendError(res, err));
});

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  cors(res);
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

  if (req.method === "OPTIONS") return void res.writeHead(204).end();

  if (req.method === "GET" && url.pathname === "/api/emails") {
    return sendJson(res, 200, {
      emails: deps.store.all(),
      cursor: deps.store.cursor() ?? null,
      syncedAt: deps.store.syncedAt() ?? null,
    });
  }

  if (req.method === "POST" && url.pathname === "/api/sync") {
    const result = await syncOnce(deps);
    return sendJson(res, 200, { ...result, total: deps.store.all().length });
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

function cors(res: ServerResponse): void {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type");
}

server.listen(PORT, () => {
  console.log(`API on http://localhost:${PORT}  (GET /api/emails, POST /api/sync)`);
  console.log(`Store: ${deps.store.all().length} email(s) loaded from data/spine.json`);
});
