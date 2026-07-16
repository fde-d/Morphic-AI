import { Classification, ActionClass } from "../spine/types.js";
import type { Item } from "../spine/item.js";
import type {
  VendorManifest,
  TaxonomyDef,
  TaxonomyLabel,
  EnrichRule,
} from "../manifest/schema.js";

// ============================================================================
// E3 (enrich): taxonomy-as-config. The classifier's labels + prompt come from
// the vendor manifest's TaxonomyDef, not hardcoded TypeScript. The SPLIT
// (eng review 2026-07-04):
//
//   ENGINE (this file, vendor-agnostic) owns the classification POLICY:
//     - recall-bias (a missed action item is the worst outcome)
//     - thread-level judgment
//     - the evidence-quote requirement
//     - the output contract
//   MANIFEST owns the vendor SPECIFICS:
//     - the label set + descriptions (→ tool enum + the Classes block)
//     - a domain-framing sentence (`promptTemplate`)
//     - rules-before-LLM (`rules`) — deterministic labels with no model call
//
// So a second connector learns its taxonomy from ITS manifest; the engine never
// re-lists Gmail's classes. This mirrors E5 (viewspec/catalog.ts): the manifest
// names the vocabulary, the engine supplies the policy scaffold around it.
//
// The composed SYSTEM prompt:
//
//   {framing}                         ◄── manifest.taxonomy.promptTemplate
//
//   {RECALL_BIAS}                     ◄── engine scaffold
//
//   Classes:                          ◄── engine renders, from manifest labels
//   - <name>: <description>
//   ...
//
//   {THREAD_LEVEL}                    ◄── engine scaffold
//   {EVIDENCE}                        ◄── engine scaffold
// ============================================================================

// Engine-level policy scaffold. Vendor-agnostic — NOT in any manifest. Wording
// is deliberately class-name-free so it composes over any connector's labels
// (the Classes block names them). Kept semantically identical to the pre-E3
// hardcoded Gmail SYSTEM so the recall gate does not move.
const RECALL_BIAS =
  "Recall matters more than precision: when unsure whether the user owes an " +
  "action, lean toward an action-required class with lower confidence rather " +
  "than a no-action class — a missed action item is the worst outcome.";
const THREAD_LEVEL =
  "Judge at the THREAD level: if the user already replied and nothing new is " +
  "asked, it is likely a no-action class.";
const EVIDENCE =
  "Always quote a short piece of the item as evidence for your call.";

// The manifest's taxonomy, resolved into what the classifier consumes. The
// promptTemplate becomes `framing`; labels/rules pass through typed.
export interface ResolvedTaxonomy {
  labels: readonly TaxonomyLabel[];
  rules: readonly EnrichRule[];
  // The vendor's domain-framing block (manifest.taxonomy.promptTemplate).
  framing: string;
}

// Resolve the taxonomy from a loaded, validated manifest. Throws if the manifest
// declares no taxonomy (Tier < 1) — a classifier cannot run without one, and the
// manifest loader already gates `tier >= 1` on a taxonomy (M400), so this only
// fires for genuine misuse (classifying against a Tier-0 connector).
export function resolveTaxonomy(manifest: VendorManifest): ResolvedTaxonomy {
  const t: TaxonomyDef | undefined = manifest.taxonomy;
  if (!t) {
    throw new Error(
      `manifest "${manifest.vendorId}" has no taxonomy — cannot classify a ` +
        `Tier-${manifest.tier} (enrichment-less) connector.`,
    );
  }
  return { labels: t.labels, rules: t.rules, framing: t.promptTemplate.trim() };
}

// The class names the tool enum offers the model — drawn from the manifest, so
// the taxonomy is defined in exactly one place.
export function classNames(tax: ResolvedTaxonomy): string[] {
  return tax.labels.map((l) => l.name);
}

// Compose the SYSTEM prompt: manifest framing + engine policy scaffold + the
// manifest-derived Classes block. This is the single canonical prompt builder
// (eng review finding 7) — no scaffold strings scattered in the classifier.
export function renderSystemPrompt(tax: ResolvedTaxonomy): string {
  const classes = tax.labels.map((l) => `- ${l.name}: ${l.description}`).join("\n");
  return [
    tax.framing,
    "",
    RECALL_BIAS,
    "",
    "Classes:",
    classes,
    "",
    THREAD_LEVEL,
    EVIDENCE,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Rules-before-LLM (spike finding 3). A rule assigns a label deterministically
// from an Item's fields with NO model call — HubSpot's overdue_task / stalled_deal
// are mostly this; Gmail ships zero rules, so applyRules always returns null for
// Gmail and its classify path is unchanged.
//
// Flow position (eng review finding 2): prefilter(auto_include) → applyRules →
// LLM. First matching rule wins (documented array-order precedence); no match
// falls through to the model.
//
// Pinned op semantics (eng review finding / codex #5):
//   equals/notEquals  string-exact; MISSING field → no match (never throws)
//   before/after      parse both sides as ISO dates; rule value "now" means the
//                     caller clock; unparseable → no match
//   isEmpty           matches when the field is missing OR empty
//   isNotEmpty        matches when the field is present AND non-empty
// No numeric coercion; a field that is not a scalar (e.g. parties) is treated as
// absent.
// ---------------------------------------------------------------------------

// A rule-fired verdict. Deterministic, so confidence is 1.0; evidence names the
// rule condition (the model quoted the email, a rule quotes itself). actionType
// is null (rules assign a class, not a finer action kind); dueDate mirrors the
// item's own deadline when it has one; importance defaults to normal (the Item
// carries no sender-importance slot).
export function ruleVerdict(rule: EnrichRule, item: Item): Classification {
  const cond = `${rule.when.field} ${rule.when.op}${
    rule.when.value !== undefined ? ` ${rule.when.value}` : ""
  }`;
  return Classification.parse({
    actionClass: rule.label,
    actionType: null,
    confidence: 1,
    evidence: `${rule.label} by rule (${cond})`.slice(0, 280),
    dueDate: item.dueDate ?? null,
    senderImportance: "normal",
  });
}

export interface RuleContext {
  now?: Date;
}

// Run the rules over an item; return the first match's verdict, else null.
export function applyRules(
  rules: readonly EnrichRule[],
  item: Item,
  ctx: RuleContext | Date = {},
): Classification | null {
  const now = ctx instanceof Date ? ctx : (ctx.now ?? new Date());
  for (const rule of rules) {
    if (ruleMatches(rule, item, now)) return ruleVerdict(rule, item);
  }
  return null;
}

function ruleMatches(rule: EnrichRule, item: Item, now: Date): boolean {
  const v = fieldValue(item, rule.when.field);
  const target = resolveRuleValue(rule.when.value, now);
  switch (rule.when.op) {
    case "equals":
      return v !== undefined && v === target;
    case "notEquals":
      return v !== undefined && v !== target;
    case "before":
      return dateCompare(v, target) === "before";
    case "after":
      return dateCompare(v, target) === "after";
    case "isEmpty":
      return v === undefined || v === "";
    case "isNotEmpty":
      return v !== undefined && v !== "";
    default:
      return false;
  }
}

function resolveRuleValue(value: string | undefined, now: Date): string | undefined {
  if (value !== "now" && value !== "{{now}}") return value;
  return now.toISOString();
}

// Read a scalar field off an Item: neutral slot first (title/status/dueDate/…),
// then the vendor payload bag. Non-scalar slots (parties, payload objects) and
// absent fields both read as undefined — the "missing → no match" case.
function fieldValue(item: Item, field: string): string | undefined {
  const slot = (item as unknown as Record<string, unknown>)[field];
  const scalar = asScalar(slot);
  if (scalar !== undefined) return scalar;
  const payload = item.payload as Record<string, unknown> | undefined;
  if (payload && Object.prototype.hasOwnProperty.call(payload, field)) {
    return asScalar(payload[field]);
  }
  return undefined;
}

function asScalar(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return undefined; // objects/arrays are not comparable fields
}

type DateOrder = "before" | "after" | "equal" | "incomparable";

function dateCompare(a: string | undefined, b: string | undefined): DateOrder {
  if (a === undefined || b === undefined) return "incomparable";
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return "incomparable";
  if (ta < tb) return "before";
  if (ta > tb) return "after";
  return "equal";
}

// Re-exported so callers can build the tool enum against the spine's canonical
// class set when they are not manifest-driven (the drift guard keeps the two
// equal for Gmail).
export { ActionClass };
