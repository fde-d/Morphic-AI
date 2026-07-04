import { HUBSPOT_OBJECT_TYPES, LAST_MODIFIED_PROP, PROPERTIES } from "./types.js";
import type { CodeBinding } from "../../manifest/integrity.js";

// The JSON↔code seam for the HubSpot connector (fde-engine.md E-M). Built from
// the connector's own constants so the manifest can never claim a property the
// code doesn't touch, or drift from LAST_MODIFIED_PROP. `properties` is the
// requested display set (PROPERTIES) plus the last-modified property the
// incremental search reads (client.ts#searchModifiedSince) — the full set of
// properties the connector actually depends on for each object type.
//
// No executors yet: HubSpot is Tier 0 (read-only), so the write registry is
// empty until E4 adds create-task / add-note / update-deal-stage.
export function hubspotCodeBinding(): CodeBinding {
  const objectTypes: CodeBinding["objectTypes"] = {};
  for (const t of HUBSPOT_OBJECT_TYPES) {
    const lastMod = LAST_MODIFIED_PROP[t];
    const properties = PROPERTIES[t].includes(lastMod)
      ? [...PROPERTIES[t]]
      : [...PROPERTIES[t], lastMod];
    objectTypes[t] = { properties, lastModifiedProp: lastMod };
  }
  return { objectTypes, executors: new Set() };
}
