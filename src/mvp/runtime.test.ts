import { describe, expect, it } from "vitest";
import type { ConnectorProvider } from "./connector.js";
import { createOperationsConnector } from "./fixtures.js";
import { ComposioReadOnlyConnectorAdapter } from "./composio-readonly-adapter.js";
import { VendorManifest } from "../manifest/schema.js";
import { createMvpRuntime } from "./runtime.js";
import { applyMvpView } from "./view.js";

const NOW = new Date("2026-07-13T16:00:00.000Z");

describe("connector-neutral MVP runtime", () => {
  it("boots with two materially different credential-free fixtures", () => {
    const runtime = createMvpRuntime(() => NOW);
    const state = runtime.bootstrap();

    expect(state.mode).toBe("connector-neutral");
    expect(state.connectors.map((connector) => connector.providerId)).toEqual([
      "fixture-operations",
      "fixture-requests",
      "composio-notion",
      "composio-linear",
      "composio-gmail",
      "composio-hubspot",
    ]);
    expect(state.sources.map((source) => source.id)).toEqual([
      "fixture-operations",
      "fixture-requests",
    ]);
    expect(state.sources.flatMap((source) => source.objectTypes)).toEqual(["work_item", "request"]);
    expect(state.workspace?.manifest.auth.strategy).toBe("none");
    expect(state.workspace?.manifest.vendorId).not.toMatch(/gmail|hubspot/);
  });

  it("connects, syncs, selects, and removes an independently managed Composio source", async () => {
    const provider = fakeExistingManagedProvider();
    const runtime = createMvpRuntime(() => NOW, true, [provider]);
    const response = await runtime.connect({ providerId: "managed-existing" });
    expect(response.status).toBe("connected");
    const connected = response.bootstrap;

    expect(connected.connectors.find((connector) => connector.providerId === "managed-existing")).toMatchObject({
      connected: true,
      connectionId: "managed-existing:default",
      transport: "composio",
    });
    expect(connected.sources.map((source) => source.id)).toContain("managed-existing:default");

    const workspace = runtime.generate({
      sourceId: "managed-existing:default",
      intent: { goal: "Show independent live work", focus: "attention", layout: "list" },
    });
    expect(workspace.spec.sourceId).toBe("managed-existing:default");
    expect(workspace.source.providerId).toBe("managed-existing");
    expect(workspace.source.kind).toBe("live");

    const synced = await runtime.sync({ connectionId: "managed-existing:default" });
    expect(synced.sources.find((source) => source.id === "managed-existing:default")?.lastSyncedAt).toBe(NOW.toISOString());

    const disconnected = await runtime.disconnect({ connectionId: "managed-existing:default" });
    expect(disconnected.sources.map((source) => source.id)).not.toContain("managed-existing:default");
    expect(disconnected.workspace).toBeNull();
    expect(disconnected.sources).toHaveLength(2);
  });

  it("keeps hosted authorization pending until the managed connector confirms it", async () => {
    const runtime = createMvpRuntime(() => NOW, true, [fakeManagedProvider()]);
    const started = await runtime.connect({ providerId: "managed-test" });

    expect(started).toMatchObject({
      status: "authorization_required",
      authorization: {
        providerId: "managed-test",
        redirectUrl: "https://connect.example.test/authorize",
      },
    });
    expect(started.bootstrap.connectors.find((connector) => connector.providerId === "managed-test")).toMatchObject({
      authorizing: true,
      connected: false,
      transport: "composio",
      mcpAvailable: true,
    });
    expect(JSON.stringify(started.bootstrap)).not.toContain("mcp-secret-header");

    const completed = await runtime.complete({ providerId: "managed-test" });
    expect(completed.connectors.find((connector) => connector.providerId === "managed-test")).toMatchObject({
      authorizing: false,
      connected: true,
    });
    expect(completed.sources.find((source) => source.providerId === "managed-test")).toMatchObject({
      transport: "composio",
      mcpAvailable: true,
    });
  });

  it("compiles both fixture contracts through the same AppSpec flow", () => {
    const runtime = createMvpRuntime(() => NOW);
    const operations = runtime.workspace()!;
    const requests = runtime.generate({
      sourceId: "fixture-requests",
      intent: { goal: "Surface requests that need a response", focus: "status", layout: "list" },
    });

    expect(operations.spec.schemaVersion).toBe(1);
    expect(operations.records[0]?.item.objectType).toBe("work_item");
    expect(requests.spec.schemaVersion).toBe(1);
    expect(requests.records[0]?.item.objectType).toBe("request");
    expect(requests.spec.views.map((view) => view.id)).toEqual(["attention", "all", "cleared"]);
    expect(requests.spec.actions).toEqual(["acknowledge", "assign"]);
  });

  it("previews before executing and records the confirmed mock action", () => {
    const runtime = createMvpRuntime(() => NOW);
    const before = runtime.workspace()!;
    const item = before.records.find((record) => record.judgment.recommendedAction === "resolve")!;
    const preview = runtime.preview({ itemId: item.item.id, actionName: "resolve" });

    expect(preview.safety).toBe("safe-write");
    expect(preview.before.attention).toBe(true);
    expect(preview.after.attention).toBe(false);
    expect(runtime.workspace()?.audit).toHaveLength(0);

    const result = runtime.execute({ itemId: item.item.id, actionName: "resolve" });
    expect(result.workspace.audit).toHaveLength(1);
    expect(result.workspace.records.find((record) => record.item.id === item.item.id)?.judgment.attention).toBe(false);
    expect(result.event.actionName).toBe("resolve");
  });

  it("applies the generated view deterministically and reset restores the seed", () => {
    const runtime = createMvpRuntime(() => NOW);
    const workspace = runtime.workspace()!;
    const view = applyMvpView(workspace.spec.views[0]!, workspace.records);
    const initialAttention = view.total;
    const item = workspace.records.find((record) => record.judgment.recommendedAction === "resolve")!;

    runtime.execute({ itemId: item.item.id, actionName: "resolve" });
    const changed = runtime.workspace()!;
    expect(applyMvpView(changed.spec.views[0]!, changed.records).total).toBe(initialAttention - 1);

    const reset = runtime.reset();
    expect(applyMvpView(reset.spec.views[0]!, reset.records).total).toBe(initialAttention);
    expect(reset.audit).toEqual([]);
  });
});

function fakeExistingManagedProvider(): ConnectorProvider {
  const fixture = createOperationsConnector(NOW);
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
        () => NOW,
      );
      await adapter.sync();
      return { status: "connected", connector: adapter };
    },
  };
}

function fakeManagedProvider(): ConnectorProvider {
  const fixture = createOperationsConnector(NOW);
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
    description: "A test managed connector.",
    authStrategy: "composio",
    transport: "composio",
    mcpAvailable: true,
    objectTypes: ["work_item"],
    supportsSync: true,
    setupHint: null,
    isConfigured: () => true,
    connect: async () => ({
      status: "authorization_required",
      authorizationId: "authorization-1",
      redirectUrl: "https://connect.example.test/authorize",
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
        () => NOW,
      );
      await adapter.sync();
      return adapter;
    },
  };
}
