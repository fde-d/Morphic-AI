import { NEUTRAL_QUERY_AXES } from "./schema.js";
import type { VendorManifest } from "./schema.js";
import { ManifestError } from "./errors.js";

// ============================================================================
// Referential integrity — the checks zod cannot express. A manifest can be
// structurally valid (right shapes, right types) and still be nonsense: a rule
// that fires on a field nobody declared, an association between object types
// that do not exist, a Tier-3 connector with no actions. These checks catch
// that, plus the JSON↔code seam (fde-engine.md E-M) that keeps the manifest and
// the connector code from drifting apart.
//
// Every function returns ManifestError[] (never throws) so loadManifest can
// aggregate and report all problems at once.
// ============================================================================

const NEUTRAL = new Set<string>(NEUTRAL_QUERY_AXES);

// A single manifest's internal cross-references.
export function checkIntegrity(m: VendorManifest): ManifestError[] {
  const errs: ManifestError[] = [];
  const objectNames = new Set(m.objectTypes.map((o) => o.name));

  // ---- object types + fields ----------------------------------------------
  const seenObjects = new Set<string>();
  for (const [i, obj] of m.objectTypes.entries()) {
    if (seenObjects.has(obj.name)) {
      errs.push(
        new ManifestError(
          "M120",
          `duplicate object type "${obj.name}". Each object type must appear once; merge the two declarations.`,
          `objectTypes.${i}.name`,
        ),
      );
    }
    seenObjects.add(obj.name);

    const fieldNames = new Set<string>();
    for (const [j, f] of obj.fields.entries()) {
      if (fieldNames.has(f.name)) {
        errs.push(
          new ManifestError(
            "M121",
            `duplicate field "${f.name}" on object "${obj.name}". A field name must be unique within its object.`,
            `objectTypes.${i}.fields.${j}.name`,
          ),
        );
      }
      fieldNames.add(f.name);

      if (f.kind === "enum" && !f.values) {
        errs.push(
          new ManifestError(
            "M110",
            `enum field "${f.name}" has no \`values\`. An enum field must list its allowed vendor values so the planner can offer them without a live API call.`,
            `objectTypes.${i}.fields.${j}`,
          ),
        );
      }
    }

    if (!fieldNames.has(obj.lastModifiedProp)) {
      errs.push(
        new ManifestError(
          "M101",
          `lastModifiedProp "${obj.lastModifiedProp}" is not a declared field on "${obj.name}". Incremental pulls read this property, so it must be one of the object's fields (spike finding 4).`,
          `objectTypes.${i}.lastModifiedProp`,
        ),
      );
    }
  }

  // ---- auth ---------------------------------------------------------------
  if (m.auth.strategy === "oauth2" && (!m.auth.authUrl || !m.auth.tokenUrl)) {
    errs.push(
      new ManifestError(
        "M122",
        `oauth2 auth requires both authUrl and tokenUrl. Without them the engine cannot run the OAuth flow.`,
        `auth`,
      ),
    );
  }

  // ---- associations -------------------------------------------------------
  for (const [i, a] of m.associations.entries()) {
    if (!objectNames.has(a.from)) {
      errs.push(undeclaredObject("M100", a.from, `associations.${i}.from`));
    }
    if (!objectNames.has(a.to)) {
      errs.push(undeclaredObject("M100", a.to, `associations.${i}.to`));
    }
  }

  // ---- taxonomy (Tier 1) --------------------------------------------------
  if (m.taxonomy) {
    const labelNames = new Set(m.taxonomy.labels.map((l) => l.name));
    const allFieldNames = new Set(
      m.objectTypes.flatMap((o) => o.fields.map((f) => f.name)),
    );
    for (const [i, r] of m.taxonomy.rules.entries()) {
      if (!labelNames.has(r.label)) {
        errs.push(
          new ManifestError(
            "M201",
            `rule targets label "${r.label}", which is not declared in taxonomy.labels. A rule can only assign a label the taxonomy defines.`,
            `taxonomy.rules.${i}.label`,
          ),
        );
      }
      if (!allFieldNames.has(r.when.field)) {
        errs.push(
          new ManifestError(
            "M200",
            `rule condition reads field "${r.when.field}", which no object declares. A rules-before-LLM condition can only read a declared field (spike finding 3).`,
            `taxonomy.rules.${i}.when.field`,
          ),
        );
      }
      const presenceOp = r.when.op === "isEmpty" || r.when.op === "isNotEmpty";
      if (presenceOp && r.when.value !== undefined) {
        errs.push(ruleValueError(i, `${r.when.op} takes no \`value\`; remove it.`));
      }
      if (!presenceOp && r.when.value === undefined) {
        errs.push(ruleValueError(i, `${r.when.op} needs a \`value\` to compare against.`));
      }
    }
  }

  // ---- field catalog (Tier 2) ---------------------------------------------
  if (m.fieldCatalog) {
    const declared = new Set(
      m.objectTypes.flatMap((o) => o.fields.map((f) => f.name)),
    );
    const axisGroups: Array<[string, string[]]> = [
      ["filterable", m.fieldCatalog.filterable],
      ["groupable", m.fieldCatalog.groupable],
      ["sortable", m.fieldCatalog.sortable],
    ];
    for (const [group, axes] of axisGroups) {
      for (const [i, axis] of axes.entries()) {
        if (!NEUTRAL.has(axis) && !declared.has(axis)) {
          errs.push(
            new ManifestError(
              "M102",
              `field-catalog axis "${axis}" is neither an engine neutral axis (${[...NEUTRAL].join(", ")}) nor a declared vendor field. The planner can only filter/group/sort on one of those.`,
              `fieldCatalog.${group}.${i}`,
            ),
          );
        }
      }
    }
  }

  // ---- actions (Tier 3) — target reference --------------------------------
  for (const [i, act] of m.actions.entries()) {
    if (!objectNames.has(act.target)) {
      errs.push(undeclaredObject("M100", act.target, `actions.${i}.target`));
    }
  }

  return [...errs, ...checkTiers(m)];
}

// Tier gating: a declared tier must actually carry the sections that tier
// promises. This is what makes `tier` a claim the loader can enforce rather
// than a comment (fde-engine.md: "read-only = Tier 0 only").
export function checkTiers(m: VendorManifest): ManifestError[] {
  const errs: ManifestError[] = [];
  if (m.tier >= 1 && !m.taxonomy) {
    errs.push(
      new ManifestError(
        "M400",
        `tier ${m.tier} promises enrichment but no \`taxonomy\` is declared. Add a taxonomy or drop to tier 0.`,
        `tier`,
      ),
    );
  }
  if (m.tier >= 2 && !m.fieldCatalog) {
    errs.push(
      new ManifestError(
        "M401",
        `tier ${m.tier} promises a planner but no \`fieldCatalog\` is declared. Add one or drop to tier 1.`,
        `tier`,
      ),
    );
  }
  if (m.tier >= 3 && m.actions.length === 0) {
    errs.push(
      new ManifestError(
        "M402",
        `tier ${m.tier} promises writes but \`actions\` is empty. Register at least one action or drop to tier 2.`,
        `tier`,
      ),
    );
  }
  return errs;
}

// ---------------------------------------------------------------------------
// The JSON↔code seam. The manifest is data; the connector is code. This check
// binds them so they cannot drift: the properties the manifest declares must be
// exactly the properties the connector requests, and every action executor the
// manifest names must exist in code. Optional — only runs when a CodeBinding is
// supplied (the pure-JSON CLI path skips it and says so).
// ---------------------------------------------------------------------------

export interface CodeBinding {
  // Per object type: the properties the connector actually requests, and the
  // last-modified property it reads. Built from the connector's own constants
  // (HubSpot: PROPERTIES + LAST_MODIFIED_PROP in connectors/hubspot/types.ts).
  objectTypes: Record<string, { properties: string[]; lastModifiedProp: string }>;
  // Names the connector's action-executor registry can resolve.
  executors: ReadonlySet<string>;
}

export function checkCodeSeam(m: VendorManifest, code: CodeBinding): ManifestError[] {
  const errs: ManifestError[] = [];

  for (const [i, obj] of m.objectTypes.entries()) {
    const codeObj = code.objectTypes[obj.name];
    if (!codeObj) continue; // object types with no code binding are not seam-checked
    const declared = new Set(obj.fields.map((f) => f.name));
    const requested = new Set(codeObj.properties);

    for (const f of obj.fields) {
      if (!requested.has(f.name)) {
        errs.push(
          new ManifestError(
            "M310",
            `manifest declares field "${f.name}" on "${obj.name}" but the connector never requests it — the field will always be empty. Add it to the connector's property list or remove it from the manifest.`,
            `objectTypes.${i}.fields`,
          ),
        );
      }
    }
    for (const prop of codeObj.properties) {
      if (!declared.has(prop)) {
        errs.push(
          new ManifestError(
            "M311",
            `connector requests property "${prop}" on "${obj.name}" that the manifest does not declare. Declare it so the planner and spine know the field exists.`,
            `objectTypes.${i}.fields`,
          ),
        );
      }
    }
    if (obj.lastModifiedProp !== codeObj.lastModifiedProp) {
      errs.push(
        new ManifestError(
          "M312",
          `lastModifiedProp for "${obj.name}" is "${obj.lastModifiedProp}" in the manifest but "${codeObj.lastModifiedProp}" in the connector. Incremental pulls will read the wrong property; make them match.`,
          `objectTypes.${i}.lastModifiedProp`,
        ),
      );
    }
  }

  for (const [i, act] of m.actions.entries()) {
    if (!code.executors.has(act.executorRef)) {
      errs.push(
        new ManifestError(
          "M300",
          `action "${act.name}" names executor "${act.executorRef}", which no code registers. The manifest cannot promise a write the connector cannot perform — register the executor or remove the action.`,
          `actions.${i}.executorRef`,
        ),
      );
    }
  }

  return errs;
}

function undeclaredObject(
  code: "M100",
  name: string,
  path: string,
): ManifestError {
  return new ManifestError(
    code,
    `references object type "${name}", which is not declared in objectTypes. Declare it or fix the reference.`,
    path,
  );
}

function ruleValueError(i: number, detail: string): ManifestError {
  return new ManifestError("M111", `rule condition: ${detail}`, `taxonomy.rules.${i}.when`);
}
