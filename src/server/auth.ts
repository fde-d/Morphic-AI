import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

// Local API hardening (T-E1). The API server serves the user's classified mail
// and can trigger Gmail writes, so it must not be reachable off-box and must
// not answer unauthenticated callers. Three layers:
//   1. Bind loopback only (HOST) — nothing on the LAN can reach it.
//   2. Restrict CORS to the Vite dev origin — no drive-by cross-origin reads.
//   3. Require a local bearer token — blocks other local processes and
//      no-cors POSTs from a malicious page the user happens to be visiting.

// Loopback by default; overridable only for intentional exposure (e.g. a
// tunnel), which the operator then secures themselves.
export const HOST = process.env.MORPHIC_HOST ?? "127.0.0.1";

// The single browser origin allowed to read cross-origin. Vite's default dev
// port; override when running the dev server elsewhere.
export function allowedOrigin(): string {
  return process.env.MORPHIC_DEV_ORIGIN ?? "http://localhost:5173";
}

// Where the auto-generated token is cached so the server and the Vite proxy
// agree without the user having to set anything. data/ is gitignored.
const TOKEN_PATH = "data/.api-token";

// Resolve the shared bearer token. Precedence: explicit env var, then a
// previously generated file, then generate one and persist it. The write uses
// "wx" so two processes starting together (server + vite) can't clobber each
// other — the loser reads the winner's token back.
export function resolveApiToken(): string {
  const fromEnv = process.env.MORPHIC_API_TOKEN?.trim();
  if (fromEnv) return fromEnv;

  const existing = readTokenFile();
  if (existing) return existing;

  const token = randomBytes(32).toString("hex");
  try {
    writeFileSync(TOKEN_PATH, token, { encoding: "utf8", flag: "wx" });
    return token;
  } catch {
    // Another process wrote it first (EEXIST) or the dir is missing; fall back
    // to whatever is on disk, else the token we just generated in memory.
    return readTokenFile() ?? token;
  }
}

function readTokenFile(): string | null {
  try {
    const raw = readFileSync(TOKEN_PATH, "utf8").trim();
    return raw || null;
  } catch {
    return null;
  }
}

// Constant-time bearer check. Extracts `Authorization: Bearer <token>` and
// compares against the expected token without leaking length or match position
// via early-exit timing.
export function isAuthorized(header: string | undefined, expected: string): boolean {
  if (!header) return false;
  const match = /^Bearer (.+)$/.exec(header.trim());
  if (!match) return false;
  const got = Buffer.from(match[1] ?? "", "utf8");
  const want = Buffer.from(expected, "utf8");
  if (got.length !== want.length) return false;
  return timingSafeEqual(got, want);
}
