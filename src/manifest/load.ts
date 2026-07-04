import { VendorManifest } from "./schema.js";
import type { CodeBinding } from "./integrity.js";
import { checkIntegrity, checkCodeSeam } from "./integrity.js";
import { ManifestError, ManifestValidationError } from "./errors.js";

// ============================================================================
// The manifest loader — the single validation entry (fde-engine.md E-M). One
// function turns raw JSON text into a typed, checked VendorManifest, or throws
// a ManifestValidationError carrying every M###-coded problem at once.
//
// Pipeline:
//   1. parse       JSON text → object       (M001 on bad JSON)
//   2. strip docs  drop "$comment" keys      (annotated JSON stays loadable)
//   3. schema      zod parse                 (M002, one per bad field)
//   4. integrity   internal cross-refs + tier gating
//   5. code seam   JSON↔code, when a binding is supplied
//
// Steps 3–5 all run before throwing so the author sees the full list. If the
// JSON is structurally broken (step 1/3) later cross-ref checks are skipped —
// they would only produce noise against a shape that does not exist yet.
// ============================================================================

export interface LoadOptions {
  // When supplied, run the JSON↔code seam check against the connector's own
  // constants + executor registry. Omit for a pure-JSON validation.
  codeBinding?: CodeBinding;
}

// Parse + validate raw manifest JSON. Throws ManifestValidationError on any
// problem; returns the typed manifest on success.
export function loadManifest(jsonText: string, opts: LoadOptions = {}): VendorManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch (e) {
    throw new ManifestValidationError([
      new ManifestError("M001", `manifest is not valid JSON: ${(e as Error).message}`),
    ]);
  }

  const cleaned = stripDocKeys(raw);

  const parsed = VendorManifest.safeParse(cleaned);
  if (!parsed.success) {
    // One M002 per zod issue, path preserved so the author can jump to it.
    throw new ManifestValidationError(
      parsed.error.issues.map(
        (issue) => new ManifestError("M002", issue.message, issue.path.join(".")),
      ),
    );
  }

  const errs = [
    ...checkIntegrity(parsed.data),
    ...(opts.codeBinding ? checkCodeSeam(parsed.data, opts.codeBinding) : []),
  ];
  if (errs.length > 0) throw new ManifestValidationError(errs);

  return parsed.data;
}

// Parse a manifest already loaded as an object (e.g. an imported JSON module),
// skipping the JSON.parse step. Same validation as loadManifest.
export function validateManifest(value: unknown, opts: LoadOptions = {}): VendorManifest {
  return loadManifest(JSON.stringify(value), opts);
}

// Recursively drop keys named "$comment" so a manifest can be annotated inline
// and still be plain, JSON.parse-able JSON (JSON has no comment syntax). A
// "$comment" value is a legal JSON string; this just keeps it out of the data
// zod sees, instead of loosening every schema object with a doc field.
export function stripDocKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripDocKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "$comment") continue;
      out[k] = stripDocKeys(v);
    }
    return out;
  }
  return value;
}
