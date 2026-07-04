// ============================================================================
// Manifest error codes — the teaching layer (fde-engine.md E-M: "M###-coded
// teaching errors"). Every failure a manifest author can hit has a stable code
// and a message that says WHAT is wrong, WHY it matters, and HOW to fix it. The
// code is the searchable handle; the message is the lesson.
//
// Ranges:
//   M0xx  structural  — JSON parse / zod schema failures
//   M1xx  internal    — cross-references inside one manifest
//   M2xx  taxonomy     — rule ↔ label / field references
//   M3xx  code seam    — JSON ↔ code (executors, connector properties)
//   M4xx  tier gating  — declared tier missing a required section
// ============================================================================

export type ManifestErrorCode =
  // M0xx structural
  | "M001" // JSON not parseable
  | "M002" // schema (zod) validation failed
  // M1xx internal referential integrity
  | "M100" // reference to an undeclared object type
  | "M101" // lastModifiedProp not among the object's fields
  | "M102" // field-catalog axis is neither neutral nor a declared field
  | "M110" // enum field missing its `values` list
  | "M111" // value op missing `value`, or presence op carrying one
  | "M120" // duplicate object-type name
  | "M121" // duplicate field name within an object
  | "M122" // oauth2 auth missing authUrl/tokenUrl (or non-oauth carrying them)
  // M2xx taxonomy
  | "M200" // rule references an undeclared field
  | "M201" // rule references an undeclared label
  // M3xx JSON ↔ code seam
  | "M300" // action executorRef has no binding in the code registry
  | "M310" // manifest declares a field the connector code does not request
  | "M311" // connector code requests a field the manifest does not declare
  | "M312" // lastModifiedProp disagrees with the connector code
  // M4xx tier gating
  | "M400" // Tier ≥1 without a taxonomy
  | "M401" // Tier ≥2 without a field catalog
  | "M402"; // Tier ≥3 without any actions

// One manifest problem. `path` is a dotted location into the manifest
// ("objectTypes.2.lastModifiedProp") so the author can jump straight to it.
export class ManifestError extends Error {
  constructor(
    readonly code: ManifestErrorCode,
    message: string,
    readonly path = "",
  ) {
    super(message);
    this.name = "ManifestError";
  }

  // "M101 at objectTypes.2.lastModifiedProp: <lesson>" — the line the CLI prints.
  format(): string {
    const where = this.path ? ` at ${this.path}` : "";
    return `${this.code}${where}: ${this.message}`;
  }
}

// Thrown by loadManifest when one or more checks fail. Aggregates so an author
// sees every problem at once, not one-per-run (DX review: teach, don't tease).
export class ManifestValidationError extends Error {
  constructor(readonly errors: ManifestError[]) {
    super(
      `manifest invalid (${errors.length} problem${errors.length === 1 ? "" : "s"}):\n` +
        errors.map((e) => "  " + e.format()).join("\n"),
    );
    this.name = "ManifestValidationError";
  }
}
