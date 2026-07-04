import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHandler, type HandlerCtx } from "./server.js";
import { isAuthorized } from "./auth.js";

const TOKEN = "test-token-abc123";
const ORIGIN = "http://localhost:5173";

// A context with just enough surface for the routes the auth tests exercise.
// Unauthenticated requests are rejected before any of this is touched.
function fakeCtx(): HandlerCtx {
  const store = {
    all: () => [{ id: "e1" }],
    cursor: () => "cur-1",
    syncedAt: () => "2026-07-03T00:00:00Z",
  };
  return {
    deps: { store },
    generator: { generate: async () => null },
    writer: {},
    notifyDeps: { store, state: {}, notifier: {} },
    token: TOKEN,
    origin: ORIGIN,
  } as unknown as HandlerCtx;
}

describe("server auth gate", () => {
  let server: Server;
  let base: string;

  beforeEach(async () => {
    server = createServer(createHandler(fakeCtx()));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("binds loopback only", () => {
    expect((server.address() as AddressInfo).address).toBe("127.0.0.1");
  });

  it("rejects a request with no Authorization header", async () => {
    const res = await fetch(`${base}/api/emails`);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("rejects a wrong bearer token", async () => {
    const res = await fetch(`${base}/api/emails`, {
      headers: { authorization: "Bearer wrong-token" },
    });
    expect(res.status).toBe(401);
  });

  it("rejects a write with no token before touching the mailbox", async () => {
    const res = await fetch(`${base}/api/action`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "e1", action: "archive" }),
    });
    expect(res.status).toBe(401);
  });

  it("allows a request carrying the correct token", async () => {
    const res = await fetch(`${base}/api/emails`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { emails: unknown[] };
    expect(body.emails).toHaveLength(1);
  });

  it("answers CORS preflight without a token, scoped to the dev origin", async () => {
    const res = await fetch(`${base}/api/emails`, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-allow-origin")).not.toBe("*");
  });
});

describe("isAuthorized", () => {
  it("accepts the exact bearer token", () => {
    expect(isAuthorized(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
  });

  it("rejects a missing, malformed, or mismatched header", () => {
    expect(isAuthorized(undefined, TOKEN)).toBe(false);
    expect(isAuthorized("", TOKEN)).toBe(false);
    expect(isAuthorized(TOKEN, TOKEN)).toBe(false); // no "Bearer " prefix
    expect(isAuthorized("Bearer ", TOKEN)).toBe(false);
    expect(isAuthorized("Bearer short", TOKEN)).toBe(false);
    expect(isAuthorized(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
  });
});
