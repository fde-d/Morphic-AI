import { HubSpotAuthError, HubSpotRateLimitError } from "./errors.js";
import { LAST_MODIFIED_PROP, type HubSpotObjectType, type HubSpotPage, type HubSpotRecord } from "./types.js";
import type { HubSpotApi } from "./port.js";

// ============================================================================
// Real HubSpotApi: thin fetch adapter over CRM v3. Auth is a private-app
// token (Bearer). Spike scope: single-tenant token auth; the multi-tenant
// OAuth flow (like src/ingest/gmail/auth.ts) is deliberately deferred — the
// HTTP surface is identical, only token acquisition differs.
// ============================================================================

const BASE = "https://api.hubapi.com";
const PAGE_SIZE = 100;

type FetchLike = typeof fetch;

export class HubSpotClient implements HubSpotApi {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async list(objectType: HubSpotObjectType, properties: string[], after?: string): Promise<HubSpotPage> {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), properties: properties.join(",") });
    if (after) params.set("after", after);
    const body = await this.request("GET", `/crm/v3/objects/${objectType}?${params}`);
    return toPage(body);
  }

  async searchModifiedSince(
    objectType: HubSpotObjectType,
    properties: string[],
    sinceMs: number,
    after?: string,
  ): Promise<HubSpotPage> {
    const prop = LAST_MODIFIED_PROP[objectType];
    const body = await this.request("POST", `/crm/v3/objects/${objectType}/search`, {
      filterGroups: [
        { filters: [{ propertyName: prop, operator: "GT", value: String(sinceMs) }] },
      ],
      sorts: [{ propertyName: prop, direction: "ASCENDING" }],
      properties,
      limit: PAGE_SIZE,
      ...(after ? { after } : {}),
    });
    return toPage(body);
  }

  private async request(method: string, path: string, json?: unknown): Promise<unknown> {
    const res = await this.fetchImpl(`${BASE}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`,
        ...(json !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
    });
    if (res.status === 401 || res.status === 403) {
      throw new HubSpotAuthError(`HubSpot auth failed (${res.status}) for ${path}`);
    }
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = res.headers.get("retry-after");
      const retryAfterMs = retryAfter ? Number(retryAfter) * 1000 : undefined;
      throw new HubSpotRateLimitError(
        `HubSpot ${res.status} for ${path}`,
        Number.isFinite(retryAfterMs) ? retryAfterMs : undefined,
      );
    }
    if (!res.ok) {
      throw new Error(`HubSpot ${res.status} for ${path}: ${await res.text()}`);
    }
    return res.json();
  }
}

// Narrow the untyped API response into HubSpotPage; missing fields default
// rather than crash so one malformed record can't kill a whole pull.
function toPage(body: unknown): HubSpotPage {
  const b = body as {
    results?: Array<Partial<HubSpotRecord>>;
    paging?: { next?: { after?: string } };
  };
  const records: HubSpotRecord[] = (b.results ?? []).map((r) => ({
    id: String(r.id ?? ""),
    properties: r.properties ?? {},
    createdAt: r.createdAt ?? "",
    updatedAt: r.updatedAt ?? "",
    archived: r.archived ?? false,
  }));
  return { records, nextAfter: b.paging?.next?.after };
}
