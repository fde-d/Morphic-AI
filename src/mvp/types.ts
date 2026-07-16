import { z } from "zod";
import { VendorManifest } from "../manifest/schema.js";
import { Item } from "../spine/item.js";

export const MvpFocus = z.enum(["attention", "deadline", "status"]);
export type MvpFocus = z.infer<typeof MvpFocus>;

export const MvpLayout = z.enum(["board", "list"]);
export type MvpLayout = z.infer<typeof MvpLayout>;

export const MvpIntent = z.object({
  goal: z.string().trim().min(3).max(180),
  focus: MvpFocus,
  layout: MvpLayout,
});
export type MvpIntent = z.infer<typeof MvpIntent>;

export const MvpJudgment = z.object({
  label: z.string().min(1),
  summary: z.string().min(1),
  evidence: z.string().min(1).max(280),
  confidence: z.number().min(0).max(1),
  attention: z.boolean(),
  recommendedAction: z.string().nullable(),
});
export type MvpJudgment = z.infer<typeof MvpJudgment>;

export const MvpRecord = z.object({
  item: Item,
  judgment: MvpJudgment,
});
export type MvpRecord = z.infer<typeof MvpRecord>;

export const MvpViewFilter = z.object({
  attention: z.boolean().optional(),
  hasDueDate: z.boolean().optional(),
});
export type MvpViewFilter = z.infer<typeof MvpViewFilter>;

export const MvpViewSpec = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  layout: MvpLayout,
  groupBy: z.enum(["none", "label", "status"]),
  sortBy: z.enum(["dueDate", "confidence", "updatedAt"]),
  direction: z.enum(["asc", "desc"]),
  filter: MvpViewFilter,
});
export type MvpViewSpec = z.infer<typeof MvpViewSpec>;

export const MvpAppSpec = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  sourceId: z.string().min(1),
  intent: MvpIntent,
  views: z.array(MvpViewSpec).min(1),
  defaultViewId: z.string().min(1),
  actions: z.array(z.string()),
  generatedAt: z.string(),
});
export type MvpAppSpec = z.infer<typeof MvpAppSpec>;

export const MvpAuditEvent = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  itemId: z.string().min(1),
  itemTitle: z.string().min(1),
  actionName: z.string().min(1),
  summary: z.string().min(1),
  createdAt: z.string(),
});
export type MvpAuditEvent = z.infer<typeof MvpAuditEvent>;

export const MvpSourceSummary = z.object({
  id: z.string().min(1),
  providerId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  objectTypes: z.array(z.string()).min(1),
  itemCount: z.number().int().nonnegative(),
  kind: z.enum(["fixture", "live"]),
  authStrategy: z.enum(["none", "composio"]),
  transport: z.enum(["fixture", "composio"]),
  mcpAvailable: z.boolean(),
  canDisconnect: z.boolean(),
  supportsSync: z.boolean(),
  lastSyncedAt: z.string().nullable(),
});
export type MvpSourceSummary = z.infer<typeof MvpSourceSummary>;

export const MvpConnectorCatalogItem = z.object({
  providerId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  kind: z.enum(["fixture", "live"]),
  authStrategy: z.enum(["none", "composio"]),
  transport: z.enum(["fixture", "composio"]),
  mcpAvailable: z.boolean(),
  objectTypes: z.array(z.string()).min(1),
  configured: z.boolean(),
  connected: z.boolean(),
  authorizing: z.boolean(),
  connectionId: z.string().nullable(),
  supportsSync: z.boolean(),
  setupHint: z.string().nullable(),
});
export type MvpConnectorCatalogItem = z.infer<typeof MvpConnectorCatalogItem>;

export const MvpWorkspace = z.object({
  source: MvpSourceSummary,
  manifest: VendorManifest,
  spec: MvpAppSpec,
  records: z.array(MvpRecord),
  audit: z.array(MvpAuditEvent),
});
export type MvpWorkspace = z.infer<typeof MvpWorkspace>;

export const MvpBootstrap = z.object({
  connectors: z.array(MvpConnectorCatalogItem).min(2),
  sources: z.array(MvpSourceSummary).min(1),
  workspace: MvpWorkspace.nullable(),
  mode: z.literal("connector-neutral"),
});
export type MvpBootstrap = z.infer<typeof MvpBootstrap>;

export const MvpConnectorAuthorization = z.object({
  providerId: z.string().min(1),
  authorizationId: z.string().min(1),
  redirectUrl: z.string().url().refine((value) => new URL(value).protocol === "https:", {
    message: "Managed sign-in links must use HTTPS.",
  }),
}).strict();
export type MvpConnectorAuthorization = z.infer<typeof MvpConnectorAuthorization>;

export const MvpConnectResponse = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("connected"),
    bootstrap: MvpBootstrap,
  }),
  z.object({
    status: z.literal("authorization_required"),
    bootstrap: MvpBootstrap,
    authorization: MvpConnectorAuthorization,
  }),
]);
export type MvpConnectResponse = z.infer<typeof MvpConnectResponse>;

export const MvpConnectRequest = z.object({
  providerId: z.string().min(1),
}).strict();
export type MvpConnectRequest = z.infer<typeof MvpConnectRequest>;

export const MvpAuthorizationRequest = z.object({
  providerId: z.string().min(1),
}).strict();
export type MvpAuthorizationRequest = z.infer<typeof MvpAuthorizationRequest>;

export const MvpConnectionRequest = z.object({
  connectionId: z.string().min(1),
}).strict();
export type MvpConnectionRequest = z.infer<typeof MvpConnectionRequest>;

export const MvpGenerateRequest = z.object({
  sourceId: z.string().min(1),
  intent: MvpIntent,
});
export type MvpGenerateRequest = z.infer<typeof MvpGenerateRequest>;

export const MvpActionRequest = z.object({
  itemId: z.string().min(1),
  actionName: z.string().min(1),
});
export type MvpActionRequest = z.infer<typeof MvpActionRequest>;

const ActionState = z.object({
  status: z.string().nullable(),
  label: z.string(),
  attention: z.boolean(),
  dueDate: z.string().nullable(),
});

export const MvpActionPreview = z.object({
  itemId: z.string().min(1),
  itemTitle: z.string().min(1),
  actionName: z.string().min(1),
  actionLabel: z.string().min(1),
  safety: z.literal("safe-write"),
  summary: z.string().min(1),
  before: ActionState,
  after: ActionState,
});
export type MvpActionPreview = z.infer<typeof MvpActionPreview>;

export class MvpError extends Error {
  constructor(
    readonly code:
      | "bad_request"
      | "not_found"
      | "invalid_manifest"
      | "no_workspace"
      | "setup_required"
      | "connection_failed",
    message: string,
  ) {
    super(message);
    this.name = "MvpError";
  }
}
