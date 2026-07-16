import type { ActionDef, VendorManifest } from "../manifest/schema.js";
import {
  MvpActionPreview,
  MvpError,
  MvpRecord,
  type MvpActionPreview as ActionPreview,
  type MvpRecord as RecordValue,
  type MvpSourceSummary,
} from "./types.js";
import { humanize } from "./view.js";

export interface ConnectorAdapter {
  readonly connectionId: string;
  readonly manifest: VendorManifest;
  readonly kind: "fixture" | "live";
  readonly canDisconnect: boolean;
  readonly supportsSync: boolean;
  summary(): MvpSourceSummary;
  read(): MvpRecord[];
  preview(actionName: string, itemId: string): MvpActionPreview;
  execute(actionName: string, itemId: string): MvpRecord;
  sync(): Promise<void>;
  lastSyncedAt(): string | null;
  reset(): void;
}

export type ConnectorTransport = "fixture" | "composio";

export type ConnectorStartResult =
  | { status: "connected"; connector: ConnectorAdapter }
  | {
      status: "authorization_required";
      authorizationId: string;
      redirectUrl: string;
    };

export interface ConnectorProvider {
  readonly providerId: string;
  readonly name: string;
  readonly description: string;
  readonly authStrategy: VendorManifest["auth"]["strategy"];
  readonly transport: "composio";
  readonly mcpAvailable: boolean;
  readonly objectTypes: string[];
  readonly supportsSync: boolean;
  readonly setupHint: string | null;
  isConfigured(): boolean;
  connect(connectionId: string): Promise<ConnectorStartResult>;
  complete?(connectionId: string, authorizationId: string): Promise<ConnectorAdapter>;
  cancel?(authorizationId: string): Promise<void>;
  disconnect?(connector: ConnectorAdapter): Promise<void>;
}

export interface FixtureActionEffect {
  describe(record: MvpRecord): string;
  apply(record: MvpRecord): MvpRecord;
}

export class FixtureConnectorAdapter implements ConnectorAdapter {
  private records: MvpRecord[];
  readonly connectionId: string;
  readonly kind = "fixture" as const;
  readonly canDisconnect = false;
  readonly supportsSync = false;

  constructor(
    readonly manifest: VendorManifest,
    private readonly description: string,
    private readonly seed: readonly MvpRecord[],
    private readonly effects: Readonly<Record<string, FixtureActionEffect>>,
    connectionId = manifest.vendorId,
  ) {
    this.connectionId = connectionId;
    this.records = seed.map((record) => MvpRecord.parse(structuredClone(record)));
  }

  summary(): MvpSourceSummary {
    return {
      id: this.connectionId,
      providerId: this.manifest.vendorId,
      name: this.manifest.displayName,
      description: this.description,
      objectTypes: this.manifest.objectTypes.map((object) => object.name),
      itemCount: this.records.length,
      kind: this.kind,
      authStrategy: this.manifest.auth.strategy,
      transport: "fixture",
      mcpAvailable: false,
      canDisconnect: this.canDisconnect,
      supportsSync: this.supportsSync,
      lastSyncedAt: null,
    };
  }

  read(): MvpRecord[] {
    return this.records.map((record) => structuredClone(record));
  }

  preview(actionName: string, itemId: string): ActionPreview {
    const { action, effect, record } = this.resolve(actionName, itemId);
    const after = MvpRecord.parse(effect.apply(structuredClone(record)));
    return MvpActionPreview.parse({
      itemId,
      itemTitle: record.item.title,
      actionName,
      actionLabel: humanize(action.name),
      safety: action.safety,
      summary: effect.describe(record),
      before: stateOf(record),
      after: stateOf(after),
    });
  }

  execute(actionName: string, itemId: string): MvpRecord {
    const { effect, record } = this.resolve(actionName, itemId);
    const next = MvpRecord.parse(effect.apply(structuredClone(record)));
    this.records = this.records.map((candidate) =>
      candidate.item.id === itemId ? next : candidate,
    );
    return structuredClone(next);
  }

  reset(): void {
    this.records = this.seed.map((record) => MvpRecord.parse(structuredClone(record)));
  }

  async sync(): Promise<void> {
    // Bundled fixtures are already fully materialized.
  }

  lastSyncedAt(): string | null {
    return null;
  }

  private resolve(actionName: string, itemId: string): {
    action: ActionDef;
    effect: FixtureActionEffect;
    record: RecordValue;
  } {
    const action = this.manifest.actions.find((candidate) => candidate.name === actionName);
    if (!action || action.safety !== "safe-write") {
      throw new MvpError("not_found", `Safe action ${actionName} is not registered`);
    }
    const effect = this.effects[action.executorRef];
    if (!effect) throw new MvpError("invalid_manifest", `Missing executor ${action.executorRef}`);
    const record = this.records.find((candidate) => candidate.item.id === itemId);
    if (!record) throw new MvpError("not_found", `Item ${itemId} was not found`);
    if (record.item.objectType !== action.target) {
      throw new MvpError("bad_request", `${actionName} cannot target ${record.item.objectType}`);
    }
    return { action, effect, record };
  }
}

function stateOf(record: MvpRecord) {
  return {
    status: record.item.status ?? null,
    label: record.judgment.label,
    attention: record.judgment.attention,
    dueDate: record.item.dueDate ?? null,
  };
}
