import { describe, expect, it } from "vitest";
import {
  resolveTaxonomy,
  renderSystemPrompt,
  classNames,
  applyRules,
} from "./taxonomy.js";
import { DEFAULT_TAXONOMY, GMAIL_MANIFEST } from "./default-taxonomy.js";
import { Classification } from "../spine/types.js";
import type { Item } from "../spine/item.js";
import type { VendorManifest, EnrichRule } from "../manifest/schema.js";

// ============================================================================
// E3: the classifier's labels + prompt are resolved FROM the vendor manifest,
// composed with the engine policy scaffold; the rules-before-LLM pass assigns a
// deterministic label with no model call.
// ============================================================================

function item(over: Partial<Item> = {}): Item {
  return {
    id: "x:1",
    vendorId: "x",
    objectType: "o",
    title: "t",
    parties: [],
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    sourceRef: "ref",
    payload: {},
    ...over,
  };
}

function rule(when: EnrichRule["when"], label = "needs_action"): EnrichRule {
  return { label, when };
}

describe("resolveTaxonomy", () => {
  it("derives the tool class enum from the manifest labels, not a constant", () => {
    const tax = resolveTaxonomy(GMAIL_MANIFEST);
    expect([...classNames(tax)].sort()).toEqual(
      ["fyi", "ignore", "needs_action", "needs_reply"].sort(),
    );
  });

  it("uses the manifest promptTemplate as the framing block only", () => {
    const tax = resolveTaxonomy(GMAIL_MANIFEST);
    expect(tax.framing).toBe(
      "You triage a single email for ONE user's inbox. Decide whether the USER must personally act, and why.",
    );
  });

  it("throws when the manifest declares no taxonomy (Tier < 1)", () => {
    const tier0 = { ...GMAIL_MANIFEST, taxonomy: undefined } as unknown as VendorManifest;
    expect(() => resolveTaxonomy(tier0)).toThrow(/no taxonomy/);
  });
});

describe("renderSystemPrompt — Gmail prompt-snapshot (recall-gate drift guard)", () => {
  // Locks the fully composed Gmail SYSTEM prompt. Any change to the engine
  // scaffold, the framing, or a label description moves this string — the test
  // then forces a deliberate re-run of `npm run eval` before the recall gate can
  // silently drift (eng review finding / codex #2).
  it("composes framing + scaffold + manifest Classes block exactly", () => {
    const system = renderSystemPrompt(DEFAULT_TAXONOMY);
    expect(system).toBe(
      `You triage a single email for ONE user's inbox. Decide whether the USER must personally act, and why.

Recall matters more than precision: when unsure whether the user owes an action, lean toward an action-required class with lower confidence rather than a no-action class — a missed action item is the worst outcome.

Classes:
- needs_reply: someone is waiting on the user's written response.
- needs_action: the user must DO something (submit a form, meet a deadline, RSVP, complete a task) — not necessarily a reply.
- fyi: relevant but no action required.
- ignore: newsletters, promotions, automated noise.

Judge at the THREAD level: if the user already replied and nothing new is asked, it is likely a no-action class.
Always quote a short piece of the item as evidence for your call.`,
    );
  });
});

describe("applyRules — rules-before-LLM evaluator", () => {
  it("Gmail ships zero rules → always null (LLM path unchanged)", () => {
    expect(applyRules(DEFAULT_TAXONOMY.rules, item())).toBeNull();
    expect(DEFAULT_TAXONOMY.rules).toHaveLength(0);
  });

  it("no matching rule → null (falls through to the model)", () => {
    const rules = [rule({ field: "status", op: "equals", value: "closed" })];
    expect(applyRules(rules, item({ status: "open" }))).toBeNull();
  });

  it("first matching rule wins (array-order precedence)", () => {
    const rules = [
      rule({ field: "status", op: "equals", value: "stalled" }, "needs_reply"),
      rule({ field: "status", op: "equals", value: "stalled" }, "needs_action"),
    ];
    const v = applyRules(rules, item({ status: "stalled" }));
    expect(v?.actionClass).toBe("needs_reply");
  });

  it("synthesized verdict is a valid Classification (conf 1.0, rule evidence)", () => {
    const rules = [rule({ field: "status", op: "equals", value: "stalled" })];
    const v = applyRules(rules, item({ status: "stalled", dueDate: "2026-03-01" }));
    expect(v).not.toBeNull();
    expect(() => Classification.parse(v)).not.toThrow();
    expect(v?.confidence).toBe(1);
    expect(v?.actionType).toBeNull();
    expect(v?.evidence).toContain("rule");
    expect(v?.dueDate).toBe("2026-03-01"); // mirrors the item's own deadline
  });

  it("synthesizes manifest-defined labels beyond Gmail's ActionClass enum", () => {
    const rules = [rule({ field: "hs_timestamp", op: "before", value: "{{now}}" }, "overdue_task")];
    const v = applyRules(
      rules,
      item({ dueDate: "2026-07-01", payload: { hs_timestamp: "2026-07-01T00:00:00Z" } }),
      { now: new Date("2026-07-08T00:00:00Z") },
    );
    expect(v?.actionClass).toBe("overdue_task");
    expect(() => Classification.parse(v)).not.toThrow();
  });

  describe("op semantics (pinned)", () => {
    it("equals matches only on exact value; missing field → no match", () => {
      const r = [rule({ field: "status", op: "equals", value: "won" })];
      expect(applyRules(r, item({ status: "won" }))).not.toBeNull();
      expect(applyRules(r, item({ status: "lost" }))).toBeNull();
      expect(applyRules(r, item())).toBeNull(); // missing → no match
    });

    it("notEquals matches present-and-different; missing field → no match", () => {
      const r = [rule({ field: "status", op: "notEquals", value: "won" })];
      expect(applyRules(r, item({ status: "lost" }))).not.toBeNull();
      expect(applyRules(r, item({ status: "won" }))).toBeNull();
      expect(applyRules(r, item())).toBeNull(); // missing → no match (never throws)
    });

    it("before/after compare ISO dates; unparseable → no match", () => {
      const before = [rule({ field: "dueDate", op: "before", value: "2026-02-01" })];
      expect(applyRules(before, item({ dueDate: "2026-01-15" }))).not.toBeNull();
      expect(applyRules(before, item({ dueDate: "2026-03-15" }))).toBeNull();
      const after = [rule({ field: "dueDate", op: "after", value: "2026-02-01" })];
      expect(applyRules(after, item({ dueDate: "2026-03-15" }))).not.toBeNull();
      expect(applyRules(before, item({ dueDate: "not-a-date" }))).toBeNull();
    });

    it('before/after can compare against the caller clock with value "now"', () => {
      const now = new Date("2026-07-08T12:00:00Z");
      const overdue = [rule({ field: "hs_timestamp", op: "before", value: "now" }, "overdue_task")];
      const future = [rule({ field: "hs_timestamp", op: "after", value: "now" }, "overdue_task")];

      const pastTask = item({ payload: { hs_timestamp: "2026-07-07T12:00:00Z" } });
      const futureTask = item({ payload: { hs_timestamp: "2026-07-09T12:00:00Z" } });

      expect(applyRules(overdue, pastTask, now)?.actionClass).toBe("overdue_task");
      expect(applyRules(overdue, futureTask, now)).toBeNull();
      expect(applyRules(future, futureTask, now)?.actionClass).toBe("overdue_task");
    });

    it("supports {{now}} as a dynamic ISO date comparison target", () => {
      const r = [rule({ field: "dueDate", op: "before", value: "{{now}}" })];
      const ctx = { now: new Date("2026-07-08T00:00:00Z") };
      expect(applyRules(r, item({ dueDate: "2026-07-01" }), ctx)).not.toBeNull();
      expect(applyRules(r, item({ dueDate: "2026-07-10" }), ctx)).toBeNull();
    });

    it("isEmpty matches missing OR empty; isNotEmpty matches present non-empty", () => {
      const empty = [rule({ field: "status", op: "isEmpty" })];
      expect(applyRules(empty, item())).not.toBeNull(); // missing
      expect(applyRules(empty, item({ status: "" }))).not.toBeNull(); // empty
      expect(applyRules(empty, item({ status: "open" }))).toBeNull();
      const notEmpty = [rule({ field: "status", op: "isNotEmpty" })];
      expect(applyRules(notEmpty, item({ status: "open" }))).not.toBeNull();
      expect(applyRules(notEmpty, item())).toBeNull();
    });

    it("reads a scalar field from the vendor payload bag", () => {
      const r = [rule({ field: "dealstage", op: "equals", value: "stalled" })];
      expect(applyRules(r, item({ payload: { dealstage: "stalled" } }))).not.toBeNull();
      expect(applyRules(r, item({ payload: { dealstage: "won" } }))).toBeNull();
    });

    it("returns a valid verdict for manifest-specific HubSpot labels", () => {
      const r = [rule({ field: "dealstage", op: "equals", value: "stalled" }, "stalled_deal")];
      const v = applyRules(r, item({ payload: { dealstage: "stalled" } }));
      expect(v?.actionClass).toBe("stalled_deal");
      expect(() => Classification.parse(v)).not.toThrow();
    });

    it("a non-scalar field (parties) reads as absent → no match", () => {
      const r = [rule({ field: "parties", op: "isNotEmpty" })];
      expect(applyRules(r, item({ parties: [{ name: "A" }] }))).toBeNull();
    });
  });
});
