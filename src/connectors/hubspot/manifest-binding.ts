import { HUBSPOT_OBJECT_TYPES, LAST_MODIFIED_PROP, PROPERTIES } from "./types.js";
import { HUBSPOT_EXECUTOR_REFS } from "./executors.js";
import type { CodeBinding } from "../../manifest/integrity.js";

// The JSON↔code seam for the HubSpot connector (fde-engine.md E-M). Built from
// the connector's own constants so the manifest can never claim a property the
// code doesn't touch, or drift from LAST_MODIFIED_PROP. `properties` is the
// requested display set (PROPERTIES) plus the last-modified property the
// incremental search reads (client.ts#searchModifiedSince) — the full set of
// properties the connector actually depends on for each object type.
//
// Executors: the create-task / add-note / update-deal-stage write executors
// exist in code (E4, executors.ts) even though the bundled hubspot manifest is
// still Tier 0 — so the JSON↔code seam (M300) resolves the moment the manifest
// bumps to Tier 3 and declares those actions (blocked on HubSpot taxonomy +
// fieldCatalog, E3/E5). Listing them now is harmless: the seam only checks
// manifest→code, so unreferenced executors on a Tier-0 manifest pass.
export function hubspotCodeBinding(): CodeBinding {
  const objectTypes: CodeBinding["objectTypes"] = {};
  for (const t of HUBSPOT_OBJECT_TYPES) {
    const lastMod = LAST_MODIFIED_PROP[t];
    const properties = PROPERTIES[t].includes(lastMod)
      ? [...PROPERTIES[t]]
      : [...PROPERTIES[t], lastMod];
    objectTypes[t] = { properties, lastModifiedProp: lastMod };
  }
  return { objectTypes, executors: new Set(HUBSPOT_EXECUTOR_REFS) };
}
