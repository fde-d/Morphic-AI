import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMvpRuntime } from "../mvp/runtime.js";
import type { MvpBootstrap } from "../mvp/types.js";
import { App } from "./App.js";

const fetchMock = vi.fn();
const NOW = new Date("2026-07-13T16:00:00.000Z");
let runtime = createMvpRuntime(() => NOW);
let connectorState: MvpBootstrap | null = null;

beforeEach(() => {
  runtime = createMvpRuntime(() => NOW);
  connectorState = null;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) as unknown : null;
    if (input === "/api/mvp/bootstrap") return response(connectorState ?? runtime.bootstrap());
    if (input === "/api/mvp/connectors/connect") {
      const request = body as { providerId?: string };
      const base = runtime.bootstrap();
      if (request.providerId === "composio-notion") {
        connectorState = {
          ...base,
          connectors: base.connectors.map((connector) =>
            connector.providerId === "composio-notion"
              ? { ...connector, configured: true, authorizing: true }
              : connector,
          ),
        };
        return response({
          status: "authorization_required",
          bootstrap: connectorState,
          authorization: {
            providerId: "composio-notion",
            authorizationId: "authorization-1",
            redirectUrl: "https://connect.example.test/notion",
          },
        });
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }
    if (input === "/api/mvp/connectors/complete") {
      const base = connectorState ?? runtime.bootstrap();
      const source = {
        ...base.sources[0]!,
        id: "composio-notion:default",
        providerId: "composio-notion",
        name: "Notion through Composio",
        description: "A managed Notion test source.",
        objectTypes: ["page"],
        itemCount: 3,
        kind: "live" as const,
        authStrategy: "composio" as const,
        transport: "composio" as const,
        mcpAvailable: true,
        canDisconnect: true,
        supportsSync: true,
        lastSyncedAt: NOW.toISOString(),
      };
      connectorState = {
        ...base,
        connectors: base.connectors.map((connector) =>
          connector.providerId === "composio-notion"
            ? { ...connector, configured: true, authorizing: false, connected: true, connectionId: source.id }
            : connector,
        ),
        sources: [...base.sources, source],
      };
      return response(connectorState);
    }
    if (input === "/api/mvp/generate") return response({ workspace: runtime.generate(body) });
    if (input === "/api/mvp/action/preview") return response({ preview: runtime.preview(body) });
    if (input === "/api/mvp/action/execute") return response(runtime.execute(body));
    if (input === "/api/mvp/reset") return response({ workspace: runtime.reset() });
    return { ok: false, status: 404, json: async () => ({}) };
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("connector-neutral App", () => {
  it("renders the generated operations workspace with trust signals", async () => {
    render(<App />);

    expect(await screen.findByText("Finish launch readiness checklist")).toBeInTheDocument();
    expect(screen.getByText("Connector-neutral MVP")).toBeInTheDocument();
    expect(screen.getByText("Sample data")).toBeInTheDocument();
    expect(screen.getAllByText(/confidence/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/security review is incomplete/i)).toBeInTheDocument();
  });

  it("offers real connectors only through Composio", async () => {
    render(<App />);
    await screen.findByText("Finish launch readiness checklist");
    await userEvent.click(screen.getByRole("button", { name: /manage connectors/i }));

    expect(screen.getByText("Notion through Composio")).toBeInTheDocument();
    expect(screen.getByText("Linear through Composio")).toBeInTheDocument();
    expect(screen.getByText("Gmail through Composio")).toBeInTheDocument();
    expect(screen.getByText("HubSpot through Composio")).toBeInTheDocument();
    expect(screen.queryByText("Gmail")).not.toBeInTheDocument();
    expect(screen.queryByText("HubSpot")).not.toBeInTheDocument();
    expect(screen.queryByText("Direct")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/private app token/i)).not.toBeInTheDocument();
  });

  it("generates the same product flow for the second fixture", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("Finish launch readiness checklist");
    await user.click(screen.getByRole("button", { name: /configure/i }));
    await user.click(screen.getByRole("button", { name: /requests sample/i }));
    const goal = screen.getByLabelText(/what should this workspace help you decide/i);
    fireEvent.change(goal, { target: { value: "Surface incoming requests that need a response" } });
    await user.click(screen.getByRole("button", { name: /generate workspace/i }));

    expect(await screen.findByText("Payment failure affecting renewals")).toBeInTheDocument();
    expect(screen.getByText("Requests sample workspace")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/mvp/generate",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("finishes a Composio hosted sign-in without exposing MCP credentials", async () => {
    const base = runtime.bootstrap();
    connectorState = {
      ...base,
      connectors: base.connectors.map((connector) =>
        connector.providerId === "composio-notion" ? { ...connector, configured: true } : connector,
      ),
    };
    const open = vi.fn();
    vi.stubGlobal("open", open);
    render(<App />);
    await screen.findByText("Finish launch readiness checklist");
    await userEvent.click(screen.getByRole("button", { name: /manage connectors/i }));

    expect(screen.getAllByText("Session SDK sync").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /add notion through composio/i }));
    expect(open).toHaveBeenCalledWith("https://connect.example.test/notion", "_blank", "noopener,noreferrer");
    expect(await screen.findByText("Secure sign-in started")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /i've finished/i }));

    expect(await screen.findByText("3 records available")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/mvp/connectors/complete",
      expect.objectContaining({ method: "POST" }),
    );
    expect(document.body.textContent).not.toContain("mcp-secret-header");
  });

  it("requires preview before action execution and shows the audit event", async () => {
    render(<App />);
    await screen.findByText("Finish launch readiness checklist");
    const resolveButtons = screen.getAllByRole("button", { name: "Resolve" });
    await userEvent.click(resolveButtons[0]!);

    expect(await screen.findByText("Preview: Resolve")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /confirm action/i }));

    await waitFor(() => {
      expect(screen.getByLabelText("Audit history")).toHaveTextContent("Finish launch readiness checklist");
    });
  });
});

function response(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}
