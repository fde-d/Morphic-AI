import { withRetry, type RetryOptions } from "./backoff.js";
import { toItem } from "./map.js";
import type { HubSpotApi } from "./port.js";
import { HUBSPOT_OBJECT_TYPES, PROPERTIES, type ConnectorItem, type HubSpotObjectType } from "./types.js";

// ============================================================================
// HubSpotIngest — the second `Ingest`-style port (design.md E1).
//
// Deliberately NOT implementing src/ingest/types.ts `Ingest`: that interface
// returns RawMessage (meta + transient body + threadContext), which is
// email-shaped. The honest second port pulls typed items instead — the diff
// between this interface and Gmail's is the E2 spec. See
// docs/planning/spike-e1-hubspot.md "abstractions forced".
//
// Cursor semantics: ISO timestamp of the newest `updatedAt` seen. First pull
// (no cursor) walks the list endpoints; incremental pulls use the search API
// filtered on last-modified > cursor. Same resumability contract as Gmail's
// historyId, different mechanism — HubSpot has no history log, so deletes are
// invisible to incremental pulls (full-pull reconcile needed periodically;
// noted in the spike doc).
// ============================================================================

export interface ItemBatch {
  items: ConnectorItem[];
  cursor: string;
}

const MAX_PAGES_PER_TYPE = 50; // spike guard: 5k records/type is plenty

export class HubSpotIngest {
  constructor(
    private readonly api: HubSpotApi,
    private readonly options: { portalId?: string; retry?: RetryOptions; types?: readonly HubSpotObjectType[] } = {},
  ) {}

  async pull(cursor?: string): Promise<ItemBatch> {
    const types = this.options.types ?? HUBSPOT_OBJECT_TYPES;
    const sinceMs = cursor ? Date.parse(cursor) : NaN;
    const incremental = Number.isFinite(sinceMs);

    const items: ConnectorItem[] = [];
    let newest = incremental ? sinceMs : 0;

    for (const type of types) {
      let after: string | undefined;
      for (let page = 0; page < MAX_PAGES_PER_TYPE; page += 1) {
        const result = await withRetry(
          () =>
            incremental
              ? this.api.searchModifiedSince(type, PROPERTIES[type], sinceMs, after)
              : this.api.list(type, PROPERTIES[type], after),
          this.options.retry,
        );
        for (const record of result.records) {
          if (record.archived) continue;
          items.push(toItem(type, record, this.options.portalId));
          const t = Date.parse(record.updatedAt);
          if (Number.isFinite(t) && t > newest) newest = t;
        }
        after = result.nextAfter;
        if (!after) break;
      }
    }

    return { items, cursor: new Date(newest || Date.now()).toISOString() };
  }
}
