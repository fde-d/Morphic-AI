import type { VendorManifest as Manifest } from "../manifest/schema.js";
import type { ConnectorAdapter } from "./connector.js";
import { MvpError, MvpRecord, type MvpActionPreview, type MvpSourceSummary } from "./types.js";

export class ComposioReadOnlyConnectorAdapter implements ConnectorAdapter {
  readonly kind = "live" as const;
  readonly canDisconnect = true;
  readonly supportsSync = true;
  private records: MvpRecord[] = [];
  private syncedAt: string | null = null;

  constructor(
    readonly connectionId: string,
    readonly manifest: Manifest,
    private readonly description: string,
    private readonly load: () => Promise<MvpRecord[]>,
    private readonly now: () => Date,
  ) {}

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
      transport: "composio",
      mcpAvailable: true,
      canDisconnect: this.canDisconnect,
      supportsSync: this.supportsSync,
      lastSyncedAt: this.syncedAt,
    };
  }

  read(): MvpRecord[] {
    return structuredClone(this.records);
  }

  preview(_actionName: string, _itemId: string): MvpActionPreview {
    throw new MvpError("not_found", `${this.manifest.displayName} is read-only in the connector MVP`);
  }

  execute(_actionName: string, _itemId: string): MvpRecord {
    throw new MvpError("not_found", `${this.manifest.displayName} is read-only in the connector MVP`);
  }

  async sync(): Promise<void> {
    this.records = (await this.load()).map((record) => MvpRecord.parse(record));
    this.syncedAt = this.now().toISOString();
  }

  lastSyncedAt(): string | null {
    return this.syncedAt;
  }

  reset(): void {
    // Reset never mutates or clears a real Composio-managed connection.
  }
}
