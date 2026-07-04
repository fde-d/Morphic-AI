import { validateManifest } from "../manifest/load.js";
import { fieldCatalogFromManifest, type FieldCatalog } from "./catalog.js";
import gmailManifestJson from "../manifest/examples/gmail.manifest.json" with { type: "json" };

// ============================================================================
// The default field catalog — the Gmail catalog, derived from the connector #1
// manifest (fde-engine.md E5). This is what `viewspec/types.ts` binds its
// exported ViewSpec schema to, so the shipping Gmail planner runs on a
// manifest-derived catalog exactly like a second connector would.
//
// Two catalogs are named here on purpose:
//
//  * DEFAULT_CATALOG — a LITERAL `as const` catalog. Its precise element types
//    drive the exported ViewSpec type in types.ts, keeping every downstream type
//    (ActionClass unions, GroupBy, SortField) identical to the pre-E5 hardcoded
//    enums. The runtime z.enum()s are built from these exact values.
//
//  * DERIVED_CATALOG — the catalog `fieldCatalogFromManifest` actually computes
//    from the loaded Gmail manifest. `assertCatalogsMatch` guarantees the two
//    agree at module load: if the bundled Gmail manifest ever drifts out of sync
//    with the literal (e.g. someone drops an axis from fieldCatalog.groupable),
//    the app fails loudly at startup instead of shipping a wrong planner schema.
//
// The manifest is run through `validateManifest` (the same trust boundary
// `npm run manifest:check` uses), not trusted as raw JSON; `$comment` doc keys
// are stripped by the loader, so the annotated JSON loads unchanged.
// ============================================================================

export const GMAIL_MANIFEST = validateManifest(gmailManifestJson);

// The literal catalog. Keep in sync with the Gmail manifest's fieldCatalog +
// taxonomy; the assertion below enforces it.
export const DEFAULT_CATALOG = {
  classes: ["needs_reply", "needs_action", "fyi", "ignore"],
  actionTypes: ["reply", "deadline", "form", "rsvp", "other"],
  importance: ["high", "normal", "low"],
  bands: ["high", "medium", "low"],
  groupBy: ["none", "actionClass", "actionType", "senderImportance", "band", "dueDate"],
  sortFields: ["dueDate", "receivedAt", "confidence", "sender"],
} as const satisfies FieldCatalog;

const DERIVED_CATALOG = fieldCatalogFromManifest(GMAIL_MANIFEST);

assertCatalogsMatch(DEFAULT_CATALOG, DERIVED_CATALOG);

// Fail loudly at load if the literal catalog and the manifest-derived one
// disagree — the drift guard between the compile-time ViewSpec type and the
// runtime manifest. Order-insensitive per axis (the manifest may list axes in
// any order; only the SET must match).
function assertCatalogsMatch(literal: FieldCatalog, derived: FieldCatalog): void {
  const axes: (keyof FieldCatalog)[] = [
    "classes",
    "actionTypes",
    "importance",
    "bands",
    "groupBy",
    "sortFields",
  ];
  for (const axis of axes) {
    const a = [...literal[axis]].sort();
    const b = [...derived[axis]].sort();
    if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
      throw new Error(
        `viewspec default catalog drift on "${axis}": literal [${a.join(", ")}] ` +
          `!= manifest-derived [${b.join(", ")}]. The Gmail manifest's fieldCatalog/` +
          `taxonomy changed — update DEFAULT_CATALOG in default-catalog.ts to match.`,
      );
    }
  }
}
