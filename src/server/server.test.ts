import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHandler, type HandlerCtx } from "./server.js";
import { isAuthorized } from "./auth.js";
import type { ConnectorProvider } from "../mvp/connector.js";
import { createOperationsConnector } from "../mvp/fixtures.js";
import { ComposioReadOnlyConnectorAdapter } from "../mvp/composio-readonly-adapter.js";
import { createMvpRuntime } from "../mvp/runtime.js";
import { VendorManifest } from "../manifest/schema.js";

const TOKEN = "test-token-abc123";
const ORIGIN = "http://localhost:5173";

// A context with just enough surface for the routes the auth tests exercise.
// Unauthenticated requests are rejected before any of this is touched.
function fakeCtx(): HandlerCtx {
  const store = { all: () => [] };
  return {
    notifyDeps: { store, state: {}, notifier: {} },
    token: TOKEN,
    origin: ORIGIN,
    mvp: createMvpRuntime(
      () => new Date("2026-07-13T16:00:00.000Z"),
      true,
      [fakeExistingManagedProvider(), fakeManagedProvider()],
    ),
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
    const res = await fetch(`${base}/api/mvp/bootstrap`);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("rejects a wrong bearer token", async () => {
    const res = await fetch(`${base}/api/mvp/bootstrap`, {
      headers: { authorization: "Bearer wrong-token" },
    });
    expect(res.status).toBe(401);
  });

  it("rejects a workspace write with no token", async () => {
    const res = await fetch(`${base}/api/mvp/action/execute`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ itemId: "work-1", actionName: "resolve" }),
    });
    expect(res.status).toBe(401);
  });

  it("allows a request carrying the correct token", async () => {
    const res = await fetch(`${base}/api/mvp/bootstrap`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(res.status).toBe(200);
  });

  it("serves the connector-neutral bootstrap without vendor credentials", async () => {
    const res = await fetch(`${base}/api/mvp/bootstrap`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      mode: string;
      sources: Array<{ id: string }>;
      workspace: { manifest: { auth: { strategy: string } } };
    };
    expect(body.mode).toBe("connector-neutral");
    expect(body.sources.map((source) => source.id)).toEqual(["fixture-operations", "fixture-requests"]);
    expect(body.workspace.manifest.auth.strategy).toBe("none");
  });

  it("generates a second fixture workspace and confirms a previewed action", async () => {
    const headers = {
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
    };
    const generated = await fetch(`${base}/api/mvp/generate`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        sourceId: "fixture-requests",
        intent: { goal: "Show requests needing response", focus: "attention", layout: "board" },
      }),
    });
    expect(generated.status).toBe(200);
    const generatedBody = (await generated.json()) as {
      workspace: { records: Array<{ item: { id: string } }>; spec: { sourceId: string } };
    };
    expect(generatedBody.workspace.spec.sourceId).toBe("fixture-requests");
    const itemId = generatedBody.workspace.records[0]!.item.id;

    const previewed = await fetch(`${base}/api/mvp/action/preview`, {
      method: "POST",
      headers,
      body: JSON.stringify({ itemId, actionName: "assign" }),
    });
    expect(previewed.status).toBe(200);
    expect(await previewed.json()).toMatchObject({ preview: { safety: "safe-write", itemId } });

    const executed = await fetch(`${base}/api/mvp/action/execute`, {
      method: "POST",
      headers,
      body: JSON.stringify({ itemId, actionName: "assign" }),
    });
    expect(executed.status).toBe(200);
    const executedBody = (await executed.json()) as { workspace: { audit: unknown[] } };
    expect(executedBody.workspace.audit).toHaveLength(1);
  });

  it("connects, syncs, and removes an independent Composio-managed connector", async () => {
    const headers = {
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
    };
    const connected = await fetch(`${base}/api/mvp/connectors/connect`, {
      method: "POST",
      headers,
      body: JSON.stringify({ providerId: "managed-existing" }),
    });
    expect(connected.status).toBe(200);
    expect(await connected.json()).toMatchObject({
      status: "connected",
      bootstrap: {
        connectors: expect.arrayContaining([
          expect.objectContaining({ providerId: "managed-existing", connected: true, connectionId: "managed-existing:default" }),
        ]),
      },
    });

    const synced = await fetch(`${base}/api/mvp/connectors/sync`, {
      method: "POST",
      headers,
      body: JSON.stringify({ connectionId: "managed-existing:default" }),
    });
    expect(synced.status).toBe(200);

    const disconnected = await fetch(`${base}/api/mvp/connectors/disconnect`, {
      method: "POST",
      headers,
      body: JSON.stringify({ connectionId: "managed-existing:default" }),
    });
    expect(disconnected.status).toBe(200);
    expect(await disconnected.json()).toMatchObject({
      connectors: expect.arrayContaining([
        expect.objectContaining({ providerId: "managed-existing", connected: false, connectionId: null }),
      ]),
    });
  });

  it("starts and completes a hosted managed connector authorization", async () => {
    const headers = {
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
    };
    const started = await fetch(`${base}/api/mvp/connectors/connect`, {
      method: "POST",
      headers,
      body: JSON.stringify({ providerId: "managed-test" }),
    });
    expect(started.status).toBe(200);
    const startedText = await started.text();
    expect(startedText).not.toContain("mcp-private-header");
    expect(JSON.parse(startedText)).toMatchObject({
      status: "authorization_required",
      authorization: { providerId: "managed-test", redirectUrl: "https://connect.example.test/managed" },
      bootstrap: {
        connectors: expect.arrayContaining([
          expect.objectContaining({ providerId: "managed-test", authorizing: true, connected: false }),
        ]),
      },
    });

    const completed = await fetch(`${base}/api/mvp/connectors/complete`, {
      method: "POST",
      headers,
      body: JSON.stringify({ providerId: "managed-test" }),
    });
    expect(completed.status).toBe(200);
    expect(await completed.json()).toMatchObject({
      connectors: expect.arrayContaining([
        expect.objectContaining({ providerId: "managed-test", authorizing: false, connected: true }),
      ]),
    });
  });

  it("returns a client error for an invalid connector-neutral request", async () => {
    const res = await fetch(`${base}/api/mvp/generate`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ sourceId: "fixture-requests", intent: { goal: "" } }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_request" });
  });

  it("rejects credential fields at the Composio-only connector boundary", async () => {
    const res = await fetch(`${base}/api/mvp/connectors/connect`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        providerId: "managed-existing",
        credentials: { token: "must-not-be-accepted" },
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({ error: "invalid_request" });
    expect(JSON.stringify(body)).not.toContain("must-not-be-accepted");
  });

  it("answers CORS preflight without a token, scoped to the dev origin", async () => {
    const res = await fetch(`${base}/api/mvp/bootstrap`, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-allow-origin")).not.toBe("*");
  });
});

describe("retired direct connector routes", () => {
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

  it.each([
    ["GET", "/api/emails"],
    ["POST", "/api/sync"],
    ["GET", "/api/sync/status"],
    ["POST", "/api/demo/reset"],
    ["POST", "/api/viewspec"],
    ["POST", "/api/action"],
  ])("does not expose %s %s", async (method, path) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: method === "POST" ? "{}" : undefined,
    });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not found" });
  });
});

function fakeExistingManagedProvider(): ConnectorProvider {
  const now = new Date("2026-07-13T16:00:00.000Z");
  const fixture = createOperationsConnector(now);
  const manifest = VendorManifest.parse({
    ...fixture.manifest,
    vendorId: "managed-existing",
    displayName: "Managed existing",
    tier: 2,
    auth: { strategy: "composio", scopes: [] },
    actions: [],
  });
  return {
    providerId: "managed-existing",
    name: "Managed existing",
    description: "A test-only Composio provider with an existing account.",
    authStrategy: "composio",
    transport: "composio",
    mcpAvailable: true,
    objectTypes: ["work_item"],
    supportsSync: true,
    setupHint: null,
    isConfigured: () => true,
    connect: async (connectionId) => {
      const adapter = new ComposioReadOnlyConnectorAdapter(
        connectionId,
        manifest,
        "A connected test source.",
        async () => fixture.read().map((record) => ({
          ...record,
          item: { ...record.item, vendorId: "managed-existing" },
        })),
        () => now,
      );
      await adapter.sync();
      return { status: "connected", connector: adapter };
    },
  };
}

function fakeManagedProvider(): ConnectorProvider {
  const now = new Date("2026-07-13T16:00:00.000Z");
  const fixture = createOperationsConnector(now);
  const manifest = VendorManifest.parse({
    ...fixture.manifest,
    vendorId: "managed-test",
    displayName: "Managed test",
    tier: 2,
    auth: { strategy: "composio", scopes: [] },
    actions: [],
  });
  return {
    providerId: "managed-test",
    name: "Managed test",
    description: "A test-only managed provider.",
    authStrategy: "composio",
    transport: "composio",
    mcpAvailable: true,
    objectTypes: ["work_item"],
    supportsSync: true,
    setupHint: null,
    isConfigured: () => true,
    connect: async () => ({
      status: "authorization_required",
      authorizationId: "managed-authorization",
      redirectUrl: "https://connect.example.test/managed",
    }),
    complete: async (connectionId) => {
      const adapter = new ComposioReadOnlyConnectorAdapter(
        connectionId,
        manifest,
        "A connected managed source.",
        async () => fixture.read().map((record) => ({
          ...record,
          item: { ...record.item, vendorId: "managed-test" },
        })),
        () => now,
      );
      await adapter.sync();
      return adapter;
    },
  };
}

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
