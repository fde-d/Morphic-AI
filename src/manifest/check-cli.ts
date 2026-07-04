import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadManifest } from "./load.js";
import type { CodeBinding } from "./integrity.js";
import { ManifestValidationError } from "./errors.js";
import { hubspotCodeBinding } from "../connectors/hubspot/manifest-binding.js";

// ============================================================================
// `npm run manifest:check` — the validation entry (fde-engine.md E-M). Loads
// every example manifest through the same loader every connector uses, applies
// the JSON↔code seam where a connector supplies a code binding, and prints
// M###-coded teaching errors. Exits non-zero on any failure so CI can gate on
// it (the proof-bar guardrail, decision 4 / E7-c).
//
// Usage:
//   npm run manifest:check                 # check the bundled example manifests
//   npm run manifest:check path/to/x.json  # check specific files
// ============================================================================

// Per-vendor code bindings. A vendor listed here gets its manifest checked
// against connector code (properties, lastModifiedProp, executors); a vendor
// absent here is validated JSON-only, and the CLI says so.
const CODE_BINDINGS: Record<string, () => CodeBinding> = {
  hubspot: hubspotCodeBinding,
};

function exampleManifestPaths(): string[] {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "examples");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".manifest.json"))
    .sort()
    .map((f) => join(dir, f));
}

function main(): void {
  const args = process.argv.slice(2);
  const paths = args.length > 0 ? args.map((p) => resolve(p)) : exampleManifestPaths();

  let failed = 0;
  for (const path of paths) {
    let text: string;
    try {
      text = readFileSync(path, "utf8");
    } catch (e) {
      console.error(`✗ ${path}\n  cannot read file: ${(e as Error).message}`);
      failed++;
      continue;
    }

    // Peek at vendorId (unvalidated) to pick a code binding before the full load.
    const vendorId = peekVendorId(text);
    const binding = vendorId && CODE_BINDINGS[vendorId] ? CODE_BINDINGS[vendorId]() : undefined;
    const seam = binding ? "with code seam" : "JSON only";

    try {
      const m = loadManifest(text, { codeBinding: binding });
      console.log(`✓ ${m.vendorId} (tier ${m.tier}, ${seam}) — ${path}`);
    } catch (e) {
      failed++;
      if (e instanceof ManifestValidationError) {
        console.error(`✗ ${vendorId ?? "?"} (${seam}) — ${path}`);
        for (const err of e.errors) console.error(`    ${err.format()}`);
      } else {
        console.error(`✗ ${path}\n  ${(e as Error).message}`);
      }
    }
  }

  const ok = paths.length - failed;
  console.log(`\n${ok}/${paths.length} manifest${paths.length === 1 ? "" : "s"} valid.`);
  if (failed > 0) process.exitCode = 1;
}

// Best-effort vendorId read so the CLI can label failures and pick a binding
// even when the manifest is otherwise invalid. Returns undefined on bad JSON.
function peekVendorId(text: string): string | undefined {
  try {
    const v = (JSON.parse(text) as { vendorId?: unknown }).vendorId;
    return typeof v === "string" ? v : undefined;
  } catch {
    return undefined;
  }
}

main();
