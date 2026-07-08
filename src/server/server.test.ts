import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHandler, type HandlerCtx } from "./server.js";
import { isAuthorized } from "./auth.js";
import { createSyncWorker } from "../pipeline/sync.js";
import { InMemorySpineStore } from "../spine/store.js";
import { Classification, makeEmailMeta, toClassifiedEmail } from "../spine/types.js";
import { InMemoryNotifyState } from "../notify/state.js";
import type { Classifier } from "../classify/types.js";
import type { Ingest, IngestBatch, RawMessage } from "../ingest/types.js";

const TOKEN = "test-token-abc123";
const ORIGIN = "http://localhost:5173";

const classification = Classification.parse({
  actionClass: "needs_reply",
  actionType: "reply",
  confidence: 0.8,
  evidence: "please reply",
  dueDate: null,
  senderImportance: "normal",
});

const classifier: Classifier = {
  async classify(msg: RawMessage) {
    return Classification.parse({ ...classification, evidence: msg.meta.subject });
  },
};

function raw(id: string): RawMessage {
  return {
    meta: makeEmailMeta({
      id,
      threadId: `t-${id}`,
      from: { name: id, email: `${id}@x.com` },
      subject: `subject ${id}`,
      snippet: "...",
      receivedAt: "2026-07-01T00:00:00.000Z",
      gmailLabelIds: [],
    }),
    body: `body ${id}`,
    threadContext: [],
  };
}

function email(id: string) {
  return toClassifiedEmail(raw(id).meta, classification);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeCtx(options: { emails?: ReturnType<typeof email>[]; ingest?: Ingest } = {}): HandlerCtx {
  const store = new InMemorySpineStore({
    emails: options.emails ?? [email("e1")],
    cursor: "cur-1",
    syncedAt: "2026-07-03T00:00:00.000Z",
  });
  const deps = {
    store,
    classifier,
    ingest:
      options.ingest ??
      ({
        async poll(): Promise<IngestBatch> {
          return { messages: [], cursor: "cur-2" };
        },
      } satisfies Ingest),
  };
  return {
    deps,
    syncWorker: createSyncWorker(deps),
    generator: { generate: async () => null },
    writer: {},
    notifyDeps: {
      store,
      state: new InMemoryNotifyState(),
      notifier: { send: async () => undefined },
    },
    token: TOKEN,
    origin: ORIGIN,
  } as unknown as HandlerCtx;
}

async function getJson<T>(base: string, path: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${base}${path}`, {
    headers: { authorization: `Bearer ${TOKEN}` },
  });
  return { status: res.status, body: (await res.json()) as T };
}

async function waitFor(assertion: () => void): Promise<void> {
  let last: unknown;
  for (let i = 0; i < 20; i += 1) {
    try {
      assertion();
      return;
    } catch (err) {
      last = err;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }
  throw last;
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

describe("server sync routes", () => {
  let server: Server;
  let base: string;

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("exposes sync status while POST /api/sync is running and returns a backward-compatible result", async () => {
    const gate = deferred<IngestBatch>();
    const ingest: Ingest = {
      poll: vi.fn(async () => gate.promise),
    };
    server = createServer(createHandler(fakeCtx({ emails: [], ingest })));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;

    const post = fetch(`${base}/api/sync`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    await waitFor(() => expect(ingest.poll).toHaveBeenCalledTimes(1));

    const running = await getJson<{
      state: string;
      startedAt: string | null;
      finishedAt: string | null;
      error: string | null;
    }>(base, "/api/sync/status");
    expect(running.status).toBe(200);
    expect(running.body).toMatchObject({
      state: "running",
      finishedAt: null,
      error: null,
    });
    expect(running.body.startedAt).toEqual(expect.any(String));

    gate.resolve({ messages: [raw("a")], cursor: "cur-3" });
    const res = await post;
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      fetched: number;
      added: number;
      notified: number;
      total: number;
      joined: boolean;
      status: { state: string };
    };
    expect(body).toMatchObject({
      fetched: 1,
      added: 1,
      notified: 1,
      total: 1,
      joined: false,
      status: { state: "succeeded" },
    });
  });
});

describe("server email pagination", () => {
  let server: Server;
  let base: string;

  beforeEach(async () => {
    server = createServer(createHandler(fakeCtx({ emails: [email("a"), email("b"), email("c")] })));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("keeps the default unpaginated response for existing clients", async () => {
    const res = await getJson<{ emails: Array<{ id: string }> }>(base, "/api/emails");

    expect(res.status).toBe(200);
    expect(res.body.emails.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("paginates emails with limit and offset query params", async () => {
    const res = await getJson<{
      emails: Array<{ id: string }>;
      page: { total: number; limit: number; offset: number; hasMore: boolean; nextOffset: number | null };
    }>(base, "/api/emails?limit=2&offset=1");

    expect(res.status).toBe(200);
    expect(res.body.emails.map((e) => e.id)).toEqual(["b", "c"]);
    expect(res.body.page).toEqual({
      total: 3,
      limit: 2,
      offset: 1,
      hasMore: false,
      nextOffset: null,
    });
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
