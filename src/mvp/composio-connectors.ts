import { createHash } from "node:crypto";
import {
  Composio,
  SessionPreset,
  type ToolRouterCreateSessionConfig,
} from "@composio/core";
import { VendorManifest } from "../manifest/schema.js";
import type { ConnectorAdapter, ConnectorProvider } from "./connector.js";
import { ComposioReadOnlyConnectorAdapter } from "./composio-readonly-adapter.js";
import { MvpError, MvpRecord, type MvpRecord as RecordValue } from "./types.js";

const MAX_RECORDS_PER_TOOL = 50;

interface ManagedReadStep {
  toolSlug: string;
  objectType: string;
  arguments: Record<string, unknown>;
}

interface ManagedConnectorRecipe {
  providerId: string;
  toolkit: string;
  name: string;
  description: string;
  objectTypes: string[];
  steps: ManagedReadStep[];
}

export interface ComposioSessionPort {
  sessionId: string;
  mcp: { url: string; headers?: Record<string, string> };
  authorize(toolkit: string, options: { callbackUrl: string }): Promise<{
    id: string;
    redirectUrl?: string | null;
  }>;
  toolkits(options?: { toolkits?: string[] }): Promise<{
    items: Array<{
      slug: string;
      connection?: {
        isActive: boolean;
        connectedAccount?: { id: string; status: string };
      };
    }>;
  }>;
  execute(toolSlug: string, args?: Record<string, unknown>): Promise<{
    data: unknown;
    error?: string | null;
  }>;
  update(config: { connectedAccounts: Record<string, string[]> }): Promise<void>;
  delete(): Promise<unknown>;
}

export interface ComposioGateway {
  createSession(
    userId: string,
    config: ToolRouterCreateSessionConfig & { mcp: true },
  ): Promise<ComposioSessionPort>;
}

const RECIPES: ManagedConnectorRecipe[] = [
  {
    providerId: "composio-notion",
    toolkit: "notion",
    name: "Notion through Composio",
    description: "Connect Notion with managed sign-in and load a bounded page search as neutral workspace records.",
    objectTypes: ["page"],
    steps: [
      { toolSlug: "NOTION_SEARCH_NOTION_PAGE", objectType: "page", arguments: { query: "" } },
    ],
  },
  {
    providerId: "composio-linear",
    toolkit: "linear",
    name: "Linear through Composio",
    description: "Connect Linear through a managed account and load recent issues through an allowlisted read tool.",
    objectTypes: ["issue"],
    steps: [
      { toolSlug: "LINEAR_LIST_LINEAR_ISSUES", objectType: "issue", arguments: { limit: 50 } },
    ],
  },
  {
    providerId: "composio-gmail",
    toolkit: "gmail",
    name: "Gmail through Composio",
    description: "Use Composio-managed OAuth to load a bounded recent email page without storing Google tokens in Morphic.",
    objectTypes: ["message"],
    steps: [
      {
        toolSlug: "GMAIL_FETCH_EMAILS",
        objectType: "message",
        arguments: { query: "newer_than:30d", max_results: 50, include_payload: false },
      },
    ],
  },
  {
    providerId: "composio-hubspot",
    toolkit: "hubspot",
    name: "HubSpot through Composio",
    description: "Use a managed HubSpot connection to read bounded CRM pages without handling its token in Morphic.",
    objectTypes: ["contact", "company", "deal", "ticket"],
    steps: [
      { toolSlug: "HUBSPOT_LIST_CONTACTS", objectType: "contact", arguments: { limit: 25 } },
      { toolSlug: "HUBSPOT_LIST_COMPANIES", objectType: "company", arguments: { limit: 25 } },
      { toolSlug: "HUBSPOT_LIST_DEALS", objectType: "deal", arguments: { limit: 25 } },
      { toolSlug: "HUBSPOT_LIST_TICKETS", objectType: "ticket", arguments: { limit: 25 } },
    ],
  },
];

export function createComposioConnectorProviders(
  env: NodeJS.ProcessEnv = process.env,
  now: () => Date = () => new Date(),
  gateway?: ComposioGateway,
): ConnectorProvider[] {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  const resolvedGateway = gateway ?? (apiKey ? new SdkComposioGateway(apiKey) : null);
  return RECIPES.map((recipe) => composioProvider(recipe, env, now, resolvedGateway));
}

class SdkComposioGateway implements ComposioGateway {
  private readonly client: Composio;

  constructor(apiKey: string) {
    this.client = new Composio({ apiKey, allowTracking: false });
  }

  async createSession(
    userId: string,
    config: ToolRouterCreateSessionConfig & { mcp: true },
  ): Promise<ComposioSessionPort> {
    const session = await this.client.sessions.create(userId, config);
    return session;
  }
}

function composioProvider(
  recipe: ManagedConnectorRecipe,
  env: NodeJS.ProcessEnv,
  now: () => Date,
  gateway: ComposioGateway | null,
): ConnectorProvider {
  const pending = new Map<string, ComposioSessionPort>();
  const active = new Map<string, ComposioSessionPort>();
  const manifest = managedManifest(recipe);

  async function connectorFor(connectionId: string, session: ComposioSessionPort): Promise<ConnectorAdapter> {
    const adapter = new ComposioReadOnlyConnectorAdapter(
      connectionId,
      manifest,
      `${recipe.name} is read-only. Composio manages the external credentials; Morphic normalizes only allowlisted results.`,
      async () => loadManagedRecords(recipe, session, now()),
      now,
    );
    try {
      await adapter.sync();
      active.set(connectionId, session);
      return adapter;
    } catch {
      throw new MvpError("connection_failed", `${recipe.name} connected, but its first read could not be completed.`);
    }
  }

  return {
    providerId: recipe.providerId,
    name: recipe.name,
    description: recipe.description,
    authStrategy: "composio",
    transport: "composio",
    mcpAvailable: true,
    objectTypes: recipe.objectTypes,
    supportsSync: true,
    setupHint: "Set COMPOSIO_API_KEY on the server once. Morphic then opens Composio's secure hosted sign-in for this app.",
    isConfigured: () => Boolean(env.COMPOSIO_API_KEY?.trim()) || Boolean(gateway),
    connect: async (connectionId) => {
      if (!gateway) {
        throw new MvpError("setup_required", "Add COMPOSIO_API_KEY to .env and restart Morphic to enable managed connectors.");
      }
      let session: ComposioSessionPort;
      try {
        session = await gateway.createSession(composioUserId(env), sessionConfig(recipe));
      } catch {
        throw new MvpError("connection_failed", `${recipe.name} could not start a managed connection.`);
      }
      try {
        assertPrivateMcpSession(session);
        const connectedAccountId = await activeAccountId(session, recipe.toolkit);
        if (connectedAccountId) {
          await pinAccount(session, recipe.toolkit, connectedAccountId);
          return { status: "connected", connector: await connectorFor(connectionId, session) };
        }

        const authorization = await session.authorize(recipe.toolkit, {
          callbackUrl: callbackUrl(env, recipe.providerId),
        });
        if (!authorization.id || !authorization.redirectUrl || !isSecureHostedUrl(authorization.redirectUrl)) {
          throw new MvpError("connection_failed", `${recipe.name} did not return a valid secure sign-in link.`);
        }
        pending.set(authorization.id, session);
        return {
          status: "authorization_required",
          authorizationId: authorization.id,
          redirectUrl: authorization.redirectUrl,
        };
      } catch (error) {
        await bestEffortDelete(session);
        if (error instanceof MvpError) throw error;
        throw new MvpError("connection_failed", `${recipe.name} could not start a managed connection.`);
      }
    },
    complete: async (connectionId, authorizationId) => {
      const session = pending.get(authorizationId);
      if (!session) throw new MvpError("not_found", "That secure sign-in request is no longer active.");
      const connectedAccountId = await activeAccountId(session, recipe.toolkit);
      if (!connectedAccountId) {
        throw new MvpError("setup_required", `Finish the ${recipe.name} sign-in, then try again.`);
      }
      try {
        await pinAccount(session, recipe.toolkit, connectedAccountId);
        const connector = await connectorFor(connectionId, session);
        pending.delete(authorizationId);
        return connector;
      } catch (error) {
        pending.delete(authorizationId);
        active.delete(connectionId);
        await bestEffortDelete(session);
        if (error instanceof MvpError) throw error;
        throw new MvpError("connection_failed", `${recipe.name} could not finish the managed connection.`);
      }
    },
    cancel: async (authorizationId) => {
      const session = pending.get(authorizationId);
      pending.delete(authorizationId);
      if (session) await bestEffortDelete(session);
    },
    disconnect: async (connector) => {
      const session = active.get(connector.connectionId);
      active.delete(connector.connectionId);
      if (session) await bestEffortDelete(session);
    },
  };
}

function isSecureHostedUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function sessionConfig(recipe: ManagedConnectorRecipe): ToolRouterCreateSessionConfig & { mcp: true } {
  return {
    toolkits: [recipe.toolkit],
    tools: { [recipe.toolkit]: { enable: recipe.steps.map((step) => step.toolSlug) } },
    tags: { enable: ["readOnlyHint"], disable: ["destructiveHint"] },
    sessionPreset: SessionPreset.DIRECT_TOOLS,
    manageConnections: false,
    sandbox: { enable: false },
    mcp: true,
  };
}

function managedManifest(recipe: ManagedConnectorRecipe) {
  return VendorManifest.parse({
    vendorId: recipe.providerId,
    displayName: recipe.name,
    tier: 2,
    auth: { strategy: "composio", scopes: ["managed-by-composio"] },
    limits: { maxRequests: 20, windowMs: 10_000, retryableStatuses: [429, 500, 502, 503, 504] },
    objectTypes: recipe.objectTypes.map((name) => ({
      name,
      lastModifiedProp: "updatedAt",
      fields: [
        { name: "title", kind: "string", mapsTo: "title" },
        { name: "status", kind: "string", mapsTo: "status" },
        { name: "dueDate", kind: "date", mapsTo: "dueDate" },
        { name: "createdAt", kind: "date", mapsTo: "createdAt" },
        { name: "updatedAt", kind: "date", mapsTo: "updatedAt" },
      ],
    })),
    associations: [],
    taxonomy: {
      labels: [
        { name: "overdue", description: "The record has a due date in the past." },
        { name: "needs_attention", description: "The record appears open, unread, blocked, or urgent." },
        { name: "context", description: "The record is useful context but has no clear attention signal." },
      ],
      rules: [],
      promptTemplate: "Classify this managed connector record conservatively using only its normalized fields.",
    },
    fieldCatalog: {
      filterable: ["objectType", "label", "status", "dueDate", "confidence"],
      groupable: ["objectType", "label", "status"],
      sortable: ["dueDate", "updatedAt", "confidence"],
      defaultView: "Needs attention",
    },
    actions: [],
  });
}

async function loadManagedRecords(
  recipe: ManagedConnectorRecipe,
  session: ComposioSessionPort,
  now: Date,
): Promise<RecordValue[]> {
  const records: RecordValue[] = [];
  try {
    for (const step of recipe.steps) {
      const result = await session.execute(step.toolSlug, step.arguments);
      if (result.error) throw new Error("managed read failed");
      const rows = extractRows(result.data).slice(0, MAX_RECORDS_PER_TOOL);
      rows.forEach((row, index) => {
        records.push(normalizeRow(recipe, step, row, index, now));
      });
    }
    return records;
  } catch {
    throw new MvpError("connection_failed", `${recipe.name} could not sync through its read-only Composio session.`);
  }
}

function normalizeRow(
  recipe: ManagedConnectorRecipe,
  step: ManagedReadStep,
  row: Record<string, unknown>,
  index: number,
  now: Date,
): RecordValue {
  const fields = fieldBag(row);
  const rawId = pick(fields, ["id", "message_id", "messageId", "page_id", "issueId", "hs_object_id", "uuid"]);
  const identity = stableIdentity(scalar(rawId), row);
  const title = safeOperationalText(scalar(pick(fields, ["subject", "title", "name", "summary", "email", "identifier"])), 240)
    || `${humanObject(step.objectType)} ${index + 1}`;
  const createdAt = isoDate(pick(fields, ["createdAt", "created_at", "createdTime", "created", "date"]), now);
  const updatedAt = isoDate(
    pick(fields, ["updatedAt", "updated_at", "last_edited_time", "modifiedTime", "lastmodifieddate"]),
    new Date(createdAt),
  );
  const dueValue = pick(fields, ["dueDate", "due_date", "due", "deadline", "closedate"]);
  const dueDate = dueValue == null ? undefined : isoDate(dueValue, now);
  const status = deriveStatus(fields);
  const fallbackRef = `composio://${recipe.toolkit}/${step.toolSlug}/${encodeURIComponent(identity)}`;
  const sourceRef = safeSourceRef(
    scalar(pick(fields, ["url", "web_url", "html_url", "permalink", "link"])),
    fallbackRef,
  );
  const parties = deriveParties(fields);
  const judgment = judge(status, dueDate, fields, updatedAt, now);

  return MvpRecord.parse({
    item: {
      id: `${recipe.providerId}:${step.objectType}:${identity}`,
      vendorId: recipe.providerId,
      objectType: step.objectType,
      title,
      parties,
      createdAt,
      updatedAt,
      ...(dueDate ? { dueDate } : {}),
      ...(status ? { status } : {}),
      sourceRef,
      payload: neutralPayload(step, identity, fields, createdAt, updatedAt, dueDate, status),
    },
    judgment,
  });
}

function judge(
  status: string | undefined,
  dueDate: string | undefined,
  fields: Record<string, unknown>,
  updatedAt: string,
  now: Date,
) {
  const overdue = Boolean(dueDate && Date.parse(dueDate) < now.getTime());
  const priority = scalar(pick(fields, ["priority", "importance", "urgency"]))?.toLowerCase() ?? "";
  const needsAttention = overdue
    || /open|pending|todo|unread|blocked|overdue|in.?progress/.test(status?.toLowerCase() ?? "")
    || /urgent|high/.test(priority);
  const label = overdue ? "overdue" : needsAttention ? "needs_attention" : "context";
  const summary = overdue
    ? "This record is past its due date."
    : needsAttention
      ? "This record has an open, unread, blocked, or high-priority signal."
      : "This record is available as current operating context.";
  const evidence = overdue
    ? `Its due date ${dueDate} is before the current sync time.`
    : status
      ? `Its normalized status is ${status}.`
      : `It was last updated ${updatedAt}.`;
  return {
    label,
    summary,
    evidence: evidence.slice(0, 280),
    confidence: overdue ? 0.95 : needsAttention ? 0.82 : 0.7,
    attention: needsAttention,
    recommendedAction: null,
  };
}

function extractRows(value: unknown): Record<string, unknown>[] {
  const candidates: Array<{ rows: Record<string, unknown>[]; score: number }> = [];
  const visit = (candidate: unknown, depth: number) => {
    if (depth > 5) return;
    if (Array.isArray(candidate)) {
      const rows = candidate.filter(isRecord);
      if (rows.length) candidates.push({ rows, score: rowScore(rows) });
      candidate.slice(0, 4).forEach((entry) => visit(entry, depth + 1));
      return;
    }
    if (isRecord(candidate)) Object.values(candidate).forEach((entry) => visit(entry, depth + 1));
  };
  visit(value, 0);
  if (!candidates.length && isRecord(value)) return [value];
  candidates.sort((left, right) => right.score - left.score);
  return candidates[0]?.rows ?? [];
}

function rowScore(rows: Record<string, unknown>[]): number {
  const sampleKeys = new Set(rows.slice(0, 3).flatMap((row) => Object.keys(fieldBag(row))));
  const signals = ["id", "title", "name", "subject", "status", "createdAt", "created_at", "updatedAt", "url"];
  return Math.min(rows.length, 30) + signals.filter((key) => sampleKeys.has(key)).length * 12;
}

function fieldBag(row: Record<string, unknown>): Record<string, unknown> {
  const nested = [row.properties, row.fields, row.data].filter(isRecord);
  return Object.assign({}, ...nested, row) as Record<string, unknown>;
}

function pick(fields: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) if (fields[key] != null) return fields[key];
  return undefined;
}

function scalar(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (isRecord(value)) return scalar(value.name) ?? scalar(value.email) ?? scalar(value.value);
  return undefined;
}

function deriveStatus(fields: Record<string, unknown>): string | undefined {
  const explicit = scalar(pick(fields, ["status", "state", "stage", "dealstage", "hs_pipeline_stage"]));
  if (explicit) return safeOperationalText(explicit, 80);
  if (fields.unread === true || (Array.isArray(fields.labelIds) && fields.labelIds.includes("UNREAD"))) return "unread";
  if (fields.completed === true || fields.archived === true) return "complete";
  return undefined;
}

function deriveParties(fields: Record<string, unknown>): Array<{ name: string; email?: string }> {
  const value = pick(fields, ["from", "sender", "assignee", "owner", "email"]);
  if (Array.isArray(value)) return value.slice(0, 8).flatMap((entry) => party(entry));
  return party(value);
}

function party(value: unknown): Array<{ name: string; email?: string }> {
  if (typeof value === "string" && value.trim()) {
    const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
    return match ? [{ name: match[1]?.trim() || match[2]!, email: match[2] }] : [{ name: value.trim() }];
  }
  if (isRecord(value)) {
    const name = scalar(value.name) ?? scalar(value.displayName) ?? scalar(value.email);
    const email = scalar(value.email);
    return name ? [{ name, ...(email ? { email } : {}) }] : [];
  }
  return [];
}

function isoDate(value: unknown, fallback: Date): string {
  const text = scalar(value);
  if (text) {
    const numeric = Number(text);
    const milliseconds = Number.isFinite(numeric)
      ? numeric < 10_000_000_000 ? numeric * 1000 : numeric
      : Date.parse(text);
    if (Number.isFinite(milliseconds)) return new Date(milliseconds).toISOString();
  }
  return fallback.toISOString();
}

function stableIdentity(candidate: string | undefined, row: Record<string, unknown>): string {
  if (candidate && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(candidate)) return candidate;
  return createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 16);
}

function neutralPayload(
  step: ManagedReadStep,
  identity: string,
  fields: Record<string, unknown>,
  createdAt: string,
  updatedAt: string,
  dueDate: string | undefined,
  status: string | undefined,
): Record<string, unknown> {
  const priority = safeOperationalText(scalar(pick(fields, ["priority", "importance", "urgency"])), 80);
  return {
    externalId: identity,
    readTool: step.toolSlug,
    createdAt,
    updatedAt,
    ...(dueDate ? { dueDate } : {}),
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
    ...(typeof fields.unread === "boolean" ? { unread: fields.unread } : {}),
    ...(typeof fields.completed === "boolean" ? { completed: fields.completed } : {}),
    ...(typeof fields.archived === "boolean" ? { archived: fields.archived } : {}),
  };
}

function safeOperationalText(value: string | undefined, maxLength: number): string | undefined {
  if (!value) return undefined;
  return value
    .replace(/(\bBearer\s+)[^\s,;]+/gi, "$1[redacted]")
    .replace(/([?&](?:access_?token|refresh_?token|token|authorization|password|secret|credential|api_?key|signature)=)[^&#\s]+/gi, "$1[redacted]")
    .slice(0, maxLength);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function safeSourceRef(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    for (const key of [...url.searchParams.keys()]) {
      if (/token|authorization|password|secret|credential|api.?key|signature/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    return url.toString();
  } catch {
    return fallback;
  }
}

async function activeAccountId(session: ComposioSessionPort, toolkit: string): Promise<string | null> {
  try {
    const state = await session.toolkits({ toolkits: [toolkit] });
    const connection = state.items.find((item) => item.slug === toolkit)?.connection;
    return connection?.isActive ? connection.connectedAccount?.id ?? null : null;
  } catch {
    throw new MvpError("connection_failed", "Composio could not verify the managed account status.");
  }
}

async function pinAccount(session: ComposioSessionPort, toolkit: string, accountId: string): Promise<void> {
  try {
    await session.update({ connectedAccounts: { [toolkit]: [accountId] } });
  } catch {
    throw new MvpError("connection_failed", "Composio could not scope the session to the selected account.");
  }
}

function assertPrivateMcpSession(session: ComposioSessionPort): void {
  if (!session.mcp?.url || !session.sessionId) {
    throw new MvpError("connection_failed", "Composio did not create the expected scoped session.");
  }
}

function callbackUrl(env: NodeJS.ProcessEnv, providerId: string): string {
  const url = new URL(env.MORPHIC_DEV_ORIGIN?.trim() || "http://localhost:5173");
  url.pathname = "/";
  url.searchParams.set("morphic_connector", providerId);
  return url.toString();
}

function composioUserId(env: NodeJS.ProcessEnv): string {
  return env.MORPHIC_COMPOSIO_USER_ID?.trim() || "morphic-local-user";
}

async function bestEffortDelete(session: ComposioSessionPort): Promise<void> {
  try {
    await session.delete();
  } catch {
    // Removing the local connector must not expose or depend on remote cleanup details.
  }
}

function humanObject(value: string): string {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
