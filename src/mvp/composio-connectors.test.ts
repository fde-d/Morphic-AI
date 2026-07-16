import { describe, expect, it, vi } from "vitest";
import {
  createComposioConnectorProviders,
  type ComposioGateway,
  type ComposioSessionPort,
} from "./composio-connectors.js";

const NOW = new Date("2026-07-13T16:00:00.000Z");

describe("Composio managed connector providers", () => {
  it("uses hosted authorization, pins the account, and exposes only normalized records", async () => {
    let connected = false;
    const update = vi.fn(async () => undefined);
    const removeSession = vi.fn(async () => ({ deleted: true }));
    const session: ComposioSessionPort = {
      sessionId: "session-private-1",
      mcp: {
        url: "https://mcp.example.test/private",
        headers: { authorization: "mcp-secret-header" },
      },
      authorize: vi.fn(async () => ({
        id: "authorization-1",
        redirectUrl: "https://connect.example.test/notion",
      })),
      toolkits: vi.fn(async () => ({
        items: [{
          slug: "notion",
          connection: connected
            ? { isActive: true, connectedAccount: { id: "account-1", status: "ACTIVE" } }
            : { isActive: false },
        }],
      })),
      execute: vi.fn(async () => ({
        data: {
          results: [{
            id: "page-1",
            title: "Launch plan",
            status: "open",
            created_at: "2026-07-10T12:00:00.000Z",
            updated_at: "2026-07-13T15:00:00.000Z",
            url: "https://notion.example.test/page-1?access_token=signed-value&view=workspace",
            access_token: "should-never-cross-the-adapter",
            body: "full source content should stay out of the neutral record",
            html: "rendered source content should stay out",
            raw: "raw source content should stay out",
            content: "content field should stay out",
            snippet: "preview text should stay out",
            payload: { authorization: "payload-secret-should-stay-out" },
          }],
        },
        error: null,
      })),
      update,
      delete: removeSession,
    };
    const gateway: ComposioGateway = {
      createSession: vi.fn(async () => session),
    };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)
      .find((candidate) => candidate.providerId === "composio-notion")!;

    const started = await provider.connect("composio-notion:default");
    expect(started).toEqual({
      status: "authorization_required",
      authorizationId: "authorization-1",
      redirectUrl: "https://connect.example.test/notion",
    });

    connected = true;
    const adapter = await provider.complete!("composio-notion:default", "authorization-1");
    expect(update).toHaveBeenCalledWith({ connectedAccounts: { notion: ["account-1"] } });
    expect(adapter.summary()).toMatchObject({
      providerId: "composio-notion",
      transport: "composio",
      mcpAvailable: true,
      itemCount: 1,
    });
    expect(adapter.read()[0]).toMatchObject({
      item: {
        id: "composio-notion:page:page-1",
        title: "Launch plan",
        sourceRef: "https://notion.example.test/page-1?view=workspace",
      },
      judgment: { label: "needs_attention", attention: true },
    });
    const serializedSummary = JSON.stringify(adapter.summary());
    const serializedRecords = JSON.stringify(adapter.read());
    expect(serializedSummary).not.toContain("mcp-secret-header");
    expect(serializedRecords).not.toContain("mcp-secret-header");
    expect(serializedRecords).not.toContain("signed-value");
    expect(serializedRecords).not.toContain("should-never-cross-the-adapter");
    expect(serializedRecords).not.toContain("full source content should stay out");
    expect(serializedRecords).not.toContain("rendered source content should stay out");
    expect(serializedRecords).not.toContain("raw source content should stay out");
    expect(serializedRecords).not.toContain("content field should stay out");
    expect(serializedRecords).not.toContain("preview text should stay out");
    expect(serializedRecords).not.toContain("payload-secret-should-stay-out");

    await provider.disconnect!(adapter);
    expect(removeSession).toHaveBeenCalledOnce();
  });

  it("cancels a pending hosted authorization without creating a source", async () => {
    const removeSession = vi.fn(async () => ({ deleted: true }));
    const session = fakePendingSession(removeSession);
    const gateway: ComposioGateway = { createSession: vi.fn(async () => session) };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)[0]!;

    const started = await provider.connect(`${provider.providerId}:default`);
    expect(started.status).toBe("authorization_required");
    if (started.status !== "authorization_required") throw new Error("expected authorization");
    await provider.cancel!(started.authorizationId);
    expect(removeSession).toHaveBeenCalledOnce();
  });

  it("fetches Gmail metadata without requesting message payloads", async () => {
    const execute = vi.fn(async () => ({ data: { messages: [] }, error: null }));
    const removeSession = vi.fn(async () => ({ deleted: true }));
    const session: ComposioSessionPort = {
      sessionId: "gmail-session",
      mcp: { url: "https://mcp.example.test/gmail" },
      authorize: async () => ({ id: "unused", redirectUrl: "https://connect.example.test/gmail" }),
      toolkits: async () => ({
        items: [{
          slug: "gmail",
          connection: { isActive: true, connectedAccount: { id: "gmail-account", status: "ACTIVE" } },
        }],
      }),
      execute,
      update: async () => undefined,
      delete: removeSession,
    };
    const gateway: ComposioGateway = { createSession: vi.fn(async () => session) };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)
      .find((candidate) => candidate.providerId === "composio-gmail")!;

    const result = await provider.connect("composio-gmail:default");
    expect(result.status).toBe("connected");
    expect(execute).toHaveBeenCalledWith("GMAIL_FETCH_EMAILS", {
      query: "newer_than:30d",
      max_results: 50,
      include_payload: false,
    });
    if (result.status === "connected") await provider.disconnect!(result.connector);
    expect(removeSession).toHaveBeenCalledOnce();
  });

  it("deletes a scoped session when setup fails after creation", async () => {
    const removeSession = vi.fn(async () => ({ deleted: true }));
    const session = fakePendingSession(removeSession);
    session.toolkits = vi.fn(async () => {
      throw new Error("provider detail that must not escape");
    });
    const gateway: ComposioGateway = { createSession: vi.fn(async () => session) };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)[0]!;

    await expect(provider.connect(`${provider.providerId}:default`)).rejects.toMatchObject({
      code: "connection_failed",
      message: "Composio could not verify the managed account status.",
    });
    expect(removeSession).toHaveBeenCalledOnce();
  });

  it("returns a fixed error when Composio session creation fails", async () => {
    const gateway: ComposioGateway = {
      createSession: vi.fn(async () => {
        throw new Error("private SDK response that must not escape");
      }),
    };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)[0]!;

    await expect(provider.connect(`${provider.providerId}:default`)).rejects.toMatchObject({
      code: "connection_failed",
      message: "Notion through Composio could not start a managed connection.",
    });
  });

  it("rejects and cleans up a non-HTTPS hosted sign-in link", async () => {
    const removeSession = vi.fn(async () => ({ deleted: true }));
    const session = fakePendingSession(removeSession);
    session.authorize = vi.fn(async () => ({
      id: "unsafe-authorization",
      redirectUrl: "http://connect.example.test/notion",
    }));
    const gateway: ComposioGateway = { createSession: vi.fn(async () => session) };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)[0]!;

    await expect(provider.connect(`${provider.providerId}:default`)).rejects.toMatchObject({
      code: "connection_failed",
      message: "Notion through Composio did not return a valid secure sign-in link.",
    });
    expect(removeSession).toHaveBeenCalledOnce();
  });

  it("cleans up a completed authorization when the first normalized read fails", async () => {
    let connected = false;
    const removeSession = vi.fn(async () => ({ deleted: true }));
    const session = fakePendingSession(removeSession);
    session.toolkits = vi.fn(async () => ({
      items: [{
        slug: "notion",
        connection: connected
          ? { isActive: true, connectedAccount: { id: "account-1", status: "ACTIVE" } }
          : { isActive: false },
      }],
    }));
    session.execute = vi.fn(async () => {
      throw new Error("private remote response");
    });
    const gateway: ComposioGateway = { createSession: vi.fn(async () => session) };
    const provider = createComposioConnectorProviders({}, () => NOW, gateway)[0]!;

    const started = await provider.connect(`${provider.providerId}:default`);
    if (started.status !== "authorization_required") throw new Error("expected authorization");
    connected = true;
    await expect(provider.complete!(`${provider.providerId}:default`, started.authorizationId)).rejects.toMatchObject({
      code: "connection_failed",
      message: "Notion through Composio connected, but its first read could not be completed.",
    });
    expect(removeSession).toHaveBeenCalledOnce();
    await expect(provider.complete!(`${provider.providerId}:default`, started.authorizationId)).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

function fakePendingSession(removeSession: ReturnType<typeof vi.fn>): ComposioSessionPort {
  return {
    sessionId: "pending-session",
    mcp: { url: "https://mcp.example.test/pending", headers: { authorization: "private" } },
    authorize: async () => ({ id: "pending-authorization", redirectUrl: "https://connect.example.test/pending" }),
    toolkits: async () => ({ items: [{ slug: "notion", connection: { isActive: false } }] }),
    execute: async () => ({ data: {}, error: null }),
    update: async () => undefined,
    delete: removeSession,
  };
}
