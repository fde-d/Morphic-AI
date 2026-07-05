import { validateManifest } from "../manifest/load.js";
import { ActionClass } from "../spine/types.js";
import { resolveTaxonomy, classNames, type ResolvedTaxonomy } from "./taxonomy.js";
import gmailManifestJson from "../manifest/examples/gmail.manifest.json" with { type: "json" };

// ============================================================================
// The default taxonomy — Gmail's, resolved from the connector #1 manifest
// (fde-engine.md E3). This is what ClaudeClassifier binds to when constructed
// zero-arg, so the shipping Gmail classifier runs on a manifest-derived taxonomy
// exactly like a second connector would, with no call-site change.
//
// Drift guard (eng review finding 5 / codex #1): the tool enum offered to the
// model is built from the manifest labels, but the spine's Classification
// .actionClass is still the fixed 4-value ActionClass enum (widening it is
// deferred to the HubSpot-taxonomy epic). If the manifest's label set ever drifts
// from those 4, the model could return a label Classification.parse rejects at
// runtime, deep inside classify(). assertLabelsMatchEnum turns that into a LOUD
// startup failure instead. One source of truth (the manifest), one invariant
// (its labels == the compile-time enum) — lighter than E5's duplicated literal.
//
// The manifest is run through validateManifest (the same trust boundary
// `npm run manifest:check` uses), not trusted as raw JSON; `$comment` doc keys
// are stripped by the loader.
// ============================================================================

export const GMAIL_MANIFEST = validateManifest(gmailManifestJson);

export const DEFAULT_TAXONOMY: ResolvedTaxonomy = resolveTaxonomy(GMAIL_MANIFEST);

assertLabelsMatchEnum(classNames(DEFAULT_TAXONOMY), ActionClass.options);

// Throw at module load if the manifest's taxonomy labels are not exactly the
// spine's ActionClass set. Order-insensitive (a manifest may list labels in any
// order; only the SET must match). Exported for the drift-guard test.
export function assertLabelsMatchEnum(
  labels: readonly string[],
  enumValues: readonly string[],
): void {
  const a = [...labels].sort();
  const b = [...enumValues].sort();
  const equal = a.length === b.length && a.every((x, i) => x === b[i]);
  if (!equal) {
    throw new Error(
      `taxonomy labels drifted from the spine ActionClass enum.\n` +
        `  manifest labels : ${a.join(", ")}\n` +
        `  ActionClass enum: ${b.join(", ")}\n` +
        `Until Classification.actionClass is manifest-derived (HubSpot-taxonomy ` +
        `epic), a connector's taxonomy labels must equal the 4 spine classes.`,
    );
  }
}
