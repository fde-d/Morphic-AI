import { validateManifest } from "../manifest/load.js";
import { ActionClass } from "../spine/types.js";
import { resolveTaxonomy, classNames, type ResolvedTaxonomy } from "./taxonomy.js";
import gmailManifestJson from "../manifest/examples/gmail.manifest.json" with { type: "json" };

// The shipping default remains Gmail-shaped for the legacy classifier and
// views, but its labels come from the validated manifest. Other connectors are
// free to use their own manifest-defined labels.
export const GMAIL_MANIFEST = validateManifest(gmailManifestJson);

export const DEFAULT_TAXONOMY: ResolvedTaxonomy = resolveTaxonomy(GMAIL_MANIFEST);

assertLabelsMatchEnum(classNames(DEFAULT_TAXONOMY), ActionClass.options);

// Throw at module load if Gmail's manifest labels drift from the legacy Gmail
// ActionClass set used by the eval corpus and default ViewSpec.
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
