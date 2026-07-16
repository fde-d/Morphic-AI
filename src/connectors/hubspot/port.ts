import type { HubSpotObjectType, HubSpotPage } from "./types.js";

// Offline HubSpot-shaped read port retained for normalization and sync-strategy
// regression tests. No runtime client implements this interface; real HubSpot
// access is Composio-managed.

export interface HubSpotApi {
  // GET /crm/v3/objects/{type} — one page of records (full pull).
  list(objectType: HubSpotObjectType, properties: string[], after?: string): Promise<HubSpotPage>;

  // POST /crm/v3/objects/{type}/search — one page of records modified since
  // `sinceMs` (epoch ms), ascending by last-modified (incremental pull).
  searchModifiedSince(
    objectType: HubSpotObjectType,
    properties: string[],
    sinceMs: number,
    after?: string,
  ): Promise<HubSpotPage>;
}
