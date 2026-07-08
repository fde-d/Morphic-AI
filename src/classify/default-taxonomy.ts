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
// Drift guard (eng review finding 5 / codex #1): Gmail's default taxonomy still
// needs to match the legacy Gmail ActionClass enum because the Gmail eval corpus
// and default ViewSpec depend on that literal set. HubSpot and future connectors
// can use manifest-specific labels because Classification.actionClass is now the
// manifest-derived string boundary.
//
// The manifest is run through validateManifest (the same trust boundary
// `npm run manifest:check` uses), not trusted as raw JSON; `$comment` doc keys
// are stripped by the loader.
// ============================================================================

export const GMAIL_MANIFEST = validateManifest(gmailManifestJson);

export const DEFAULT_TAXONOMY: ResolvedTaxonomy = resolveTaxonomy(GMAIL_MANIFEST);

assertLabelsMatchEnum(classNames(DEFAULT_TAXONOMY), ActionClass.options);

// Throw at module load if Gmail's manifest labels are not exactly the legacy
// Gmail ActionClass set. Order-insensitive (a manifest may list labels in any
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
        `The default Gmail taxonomy must keep matching the Gmail ActionClass ` +
        `enum used by evals and the default ViewSpec.`,
    );
  }
}
