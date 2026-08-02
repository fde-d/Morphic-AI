import type { VendorManifest } from "../manifest/schema.js";
import { MvpAppSpec, MvpError, MvpIntent, type MvpIntent as Intent } from "./types.js";

export function compileMvpAppSpec(
  manifest: VendorManifest,
  intentInput: Intent,
  now: Date = new Date(),
  sourceId = manifest.vendorId,
): MvpAppSpec {
  const intent = MvpIntent.parse(intentInput);
  if (!manifest.taxonomy || !manifest.fieldCatalog) {
    throw new MvpError(
      "invalid_manifest",
      `${manifest.displayName} must declare taxonomy and fieldCatalog capabilities`,
    );
  }

  const primary = {
    id: "attention",
    title: intent.focus === "deadline" ? "Due next" : "Needs attention",
    description:
      intent.focus === "deadline"
        ? "Actionable work with a concrete due date."
        : "Evidence-backed work the system believes needs action.",
    layout: intent.layout,
    groupBy: intent.focus === "status" ? "status" : "label",
    sortBy: intent.focus === "deadline" ? "dueDate" : "confidence",
    direction: intent.focus === "deadline" ? "asc" : "desc",
    filter: {
      attention: true,
      ...(intent.focus === "deadline" ? { hasDueDate: true } : {}),
    },
  } as const;

  return MvpAppSpec.parse({
    schemaVersion: 1,
    id: `app:${sourceId}:${slug(intent.goal)}`,
    title: `${manifest.displayName} workspace`,
    summary: intent.goal,
    sourceId,
    intent,
    views: [
      primary,
      {
        id: "all",
        title: "All work",
        description: "The complete source snapshot, including contextual items.",
        layout: "list",
        groupBy: "status",
        sortBy: "updatedAt",
        direction: "desc",
        filter: {},
      },
      {
        id: "cleared",
        title: "Cleared",
        description: "Items resolved or moved out of the attention queue.",
        layout: "list",
        groupBy: "status",
        sortBy: "updatedAt",
        direction: "desc",
        filter: { attention: false },
      },
    ],
    defaultViewId: "attention",
    actions: manifest.actions.map((action) => action.name),
    generatedAt: now.toISOString(),
  });
}

function slug(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return normalized || "workspace";
}
