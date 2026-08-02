import type { ConnectorAdapter, ConnectorProvider } from "./connector.js";
import { compileMvpAppSpec } from "./compiler.js";
import { createFixtureConnectors } from "./fixtures.js";
import { createComposioConnectorProviders } from "./composio-connectors.js";
import {
  MvpActionRequest,
  MvpAuthorizationRequest,
  MvpBootstrap,
  MvpConnectResponse,
  MvpConnectRequest,
  MvpConnectionRequest,
  MvpError,
  MvpGenerateRequest,
  MvpWorkspace,
  type MvpActionPreview,
  type MvpAuditEvent,
  type MvpBootstrap as Bootstrap,
  type MvpConnectResponse as ConnectResponse,
  type MvpWorkspace as Workspace,
} from "./types.js";

const DEFAULT_INTENT = {
  goal: "Show the work that needs attention today",
  focus: "attention",
  layout: "board",
} as const;

export class MvpRuntime {
  private readonly connectors = new Map<string, ConnectorAdapter>();
  private readonly providers: Map<string, ConnectorProvider>;
  private readonly pendingAuthorizations = new Map<string, { connectionId: string; authorizationId: string }>();
  private sourceId: string | null = null;
  private spec: Workspace["spec"] | null = null;
  private audit: MvpAuditEvent[] = [];
  private sequence = 0;

  constructor(
    connectors: readonly ConnectorAdapter[],
    private readonly now: () => Date = () => new Date(),
    startWithDemo = true,
    providers: readonly ConnectorProvider[] = [],
  ) {
    for (const connector of connectors) this.connectors.set(connector.connectionId, connector);
    this.providers = new Map(providers.map((provider) => [provider.providerId, provider]));
    if (this.connectors.size === 0) {
      throw new MvpError("invalid_manifest", "At least one connector must be registered");
    }
    if (startWithDemo) {
      const first = connectors[0]!;
      this.generate({ sourceId: first.connectionId, intent: DEFAULT_INTENT });
    }
  }

  bootstrap(): Bootstrap {
    const sources = [...this.connectors.values()].map((connector) => connector.summary());
    const fixtureCatalog = [...this.connectors.values()]
      .filter((connector) => connector.kind === "fixture")
      .map((connector) => ({
        providerId: connector.manifest.vendorId,
        name: connector.manifest.displayName,
        description: connector.summary().description,
        kind: "fixture" as const,
        authStrategy: connector.manifest.auth.strategy,
        transport: "fixture" as const,
        mcpAvailable: false,
        objectTypes: connector.manifest.objectTypes.map((object) => object.name),
        configured: true,
        connected: true,
        authorizing: false,
        connectionId: connector.connectionId,
        supportsSync: false,
        setupHint: null,
      }));
    const liveCatalog = [...this.providers.values()].map((provider) => {
      const connection = sources.find((source) => source.providerId === provider.providerId && source.kind === "live");
      const authorizing = this.pendingAuthorizations.has(provider.providerId);
      return {
        providerId: provider.providerId,
        name: provider.name,
        description: provider.description,
        kind: "live" as const,
        authStrategy: provider.authStrategy,
        transport: provider.transport,
        mcpAvailable: provider.mcpAvailable,
        objectTypes: provider.objectTypes,
        configured: provider.isConfigured(),
        connected: Boolean(connection),
        authorizing,
        connectionId: connection?.id ?? null,
        supportsSync: provider.supportsSync,
        setupHint: provider.setupHint,
      };
    });

    return MvpBootstrap.parse({
      connectors: [...fixtureCatalog, ...liveCatalog],
      sources,
      workspace: this.workspace(),
      mode: "connector-neutral",
    });
  }

  async connect(input: unknown): Promise<ConnectResponse> {
    const request = MvpConnectRequest.parse(input);
    const provider = this.providers.get(request.providerId);
    if (!provider) throw new MvpError("not_found", `Connector ${request.providerId} was not found`);
    const existing = [...this.connectors.values()].find(
      (connector) => connector.kind === "live" && connector.manifest.vendorId === request.providerId,
    );
    if (existing) throw new MvpError("bad_request", `${provider.name} is already connected`);
    if (this.pendingAuthorizations.has(provider.providerId)) {
      throw new MvpError("bad_request", `${provider.name} already has a secure sign-in in progress`);
    }

    const connectionId = `${provider.providerId}:default`;
    const result = await provider.connect(connectionId);
    if (result.status === "authorization_required") {
      this.pendingAuthorizations.set(provider.providerId, {
        connectionId,
        authorizationId: result.authorizationId,
      });
      return MvpConnectResponse.parse({
        status: "authorization_required",
        bootstrap: this.bootstrap(),
        authorization: {
          providerId: provider.providerId,
          authorizationId: result.authorizationId,
          redirectUrl: result.redirectUrl,
        },
      });
    }
    const connector = result.connector;
    if (connector.connectionId !== connectionId || connector.manifest.vendorId !== provider.providerId) {
      throw new MvpError("invalid_manifest", `${provider.name} returned a mismatched connection contract`);
    }
    this.connectors.set(connectionId, connector);
    return MvpConnectResponse.parse({ status: "connected", bootstrap: this.bootstrap() });
  }

  async complete(input: unknown): Promise<Bootstrap> {
    const request = MvpAuthorizationRequest.parse(input);
    const provider = this.providers.get(request.providerId);
    const pending = this.pendingAuthorizations.get(request.providerId);
    if (!provider || !pending) throw new MvpError("not_found", "That secure sign-in request was not found");
    if (!provider.complete) throw new MvpError("bad_request", `${provider.name} does not use hosted sign-in`);
    const connector = await provider.complete(pending.connectionId, pending.authorizationId);
    if (connector.connectionId !== pending.connectionId || connector.manifest.vendorId !== provider.providerId) {
      throw new MvpError("invalid_manifest", `${provider.name} returned a mismatched connection contract`);
    }
    this.pendingAuthorizations.delete(request.providerId);
    this.connectors.set(connector.connectionId, connector);
    return this.bootstrap();
  }

  async cancel(input: unknown): Promise<Bootstrap> {
    const request = MvpAuthorizationRequest.parse(input);
    const provider = this.providers.get(request.providerId);
    const pending = this.pendingAuthorizations.get(request.providerId);
    if (!provider || !pending) throw new MvpError("not_found", "That secure sign-in request was not found");
    await provider.cancel?.(pending.authorizationId);
    this.pendingAuthorizations.delete(request.providerId);
    return this.bootstrap();
  }

  async sync(input: unknown): Promise<Bootstrap> {
    const request = MvpConnectionRequest.parse(input);
    const connector = this.connectors.get(request.connectionId);
    if (!connector) throw new MvpError("not_found", `Connection ${request.connectionId} was not found`);
    if (!connector.supportsSync) throw new MvpError("bad_request", `${connector.manifest.displayName} does not need syncing`);
    await connector.sync();
    return this.bootstrap();
  }

  async disconnect(input: unknown): Promise<Bootstrap> {
    const request = MvpConnectionRequest.parse(input);
    const connector = this.connectors.get(request.connectionId);
    if (!connector) throw new MvpError("not_found", `Connection ${request.connectionId} was not found`);
    if (!connector.canDisconnect) throw new MvpError("bad_request", `${connector.manifest.displayName} is a bundled sample`);
    await this.providers.get(connector.manifest.vendorId)?.disconnect?.(connector);
    this.connectors.delete(request.connectionId);
    this.audit = this.audit.filter((event) => event.sourceId !== request.connectionId);
    if (this.sourceId === request.connectionId) {
      this.sourceId = null;
      this.spec = null;
    }
    return this.bootstrap();
  }

  generate(input: unknown): MvpWorkspace {
    const request = MvpGenerateRequest.parse(input);
    const connector = this.connectors.get(request.sourceId);
    if (!connector) throw new MvpError("not_found", `Connected source ${request.sourceId} was not found`);
    this.sourceId = request.sourceId;
    this.spec = compileMvpAppSpec(connector.manifest, request.intent, this.now(), request.sourceId);
    return this.requireWorkspace();
  }

  preview(input: unknown): MvpActionPreview {
    const request = MvpActionRequest.parse(input);
    const connector = this.activeConnector();
    return connector.preview(request.actionName, request.itemId);
  }

  execute(input: unknown): { workspace: MvpWorkspace; event: MvpAuditEvent } {
    const request = MvpActionRequest.parse(input);
    const connector = this.activeConnector();
    const preview = connector.preview(request.actionName, request.itemId);
    connector.execute(request.actionName, request.itemId);
    const event: MvpAuditEvent = {
      id: `audit:${++this.sequence}`,
      sourceId: connector.connectionId,
      itemId: request.itemId,
      itemTitle: preview.itemTitle,
      actionName: request.actionName,
      summary: preview.summary,
      createdAt: this.now().toISOString(),
    };
    this.audit.unshift(event);
    return { workspace: this.requireWorkspace(), event };
  }

  reset(): MvpWorkspace {
    for (const connector of this.connectors.values()) {
      if (connector.kind === "fixture") connector.reset();
    }
    this.audit = [];
    this.sequence = 0;
    const first = [...this.connectors.values()].find((connector) => connector.kind === "fixture");
    if (!first) throw new MvpError("invalid_manifest", "No fixture connector is registered");
    return this.generate({ sourceId: first.connectionId, intent: DEFAULT_INTENT });
  }

  workspace(): MvpWorkspace | null {
    if (!this.sourceId || !this.spec) return null;
    return this.requireWorkspace();
  }

  private requireWorkspace(): MvpWorkspace {
    const connector = this.activeConnector();
    if (!this.spec) throw new MvpError("no_workspace", "Generate a workspace first");
    return MvpWorkspace.parse({
      source: connector.summary(),
      manifest: connector.manifest,
      spec: this.spec,
      records: connector.read(),
      audit: this.audit.filter((event) => event.sourceId === connector.connectionId),
    });
  }

  private activeConnector(): ConnectorAdapter {
    if (!this.sourceId) throw new MvpError("no_workspace", "Generate a workspace first");
    const connector = this.connectors.get(this.sourceId);
    if (!connector) throw new MvpError("not_found", `Connected source ${this.sourceId} was not found`);
    return connector;
  }
}

export function createMvpRuntime(
  now: () => Date = () => new Date(),
  startWithDemo = true,
  providers: readonly ConnectorProvider[] = createComposioConnectorProviders(process.env, now),
): MvpRuntime {
  const timestamp = now();
  return new MvpRuntime(createFixtureConnectors(timestamp), now, startWithDemo, providers);
}
