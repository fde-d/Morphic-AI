import type { HubSpotObjectType, HubSpotPage } from "./types.js";

// Port over the HubSpot CRM v3 API, mirroring the GmailApi port pattern
// (src/ingest/gmail/port.ts): the real client is a logic-free adapter, all
// sync strategy lives in HubSpotIngest against this interface, so tests run
// with a fake and no credentials.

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
