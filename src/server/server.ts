import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { loadDotEnv } from "../env.js";
import { buildDeps } from "../pipeline/deps.js";
import { syncOnce } from "../pipeline/sync.js";
import { GmailAuthError } from "../ingest/gmail/errors.js";

// Minimal API the PWA reads from (design: the app renders the classified spine).
// Two routes:
//   GET  /api/emails  → the current spine snapshot
//   POST /api/sync    → pull + classify new mail, then return the counts
// The Vite dev server proxies /api here, so no CORS config is needed in dev; we
// still send permissive headers for standalone use.

loadDotEnv();
const deps = buildDeps();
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

  sendJson(res, 404, { error: "not found" });
}

function sendError(res: ServerResponse, err: unknown): void {
  if (err instanceof GmailAuthError) {
    return sendJson(res, 401, { error: "reauth", message: "Reconnect Gmail (run npm run gmail:auth)." });
  }
  sendJson(res, 500, { error: "sync_failed", message: err instanceof Error ? err.message : String(err) });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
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
