import { describe, expect, it } from "vitest";
import { applyViewSpec, type ViewModel } from "./apply.js";
import { DEFAULT_VIEW_SPEC, type ViewSpec } from "./types.js";
import {
  type ActionClass,
  type ActionType,
  type ClassifiedEmail,
  type SenderImportance,
  toClassifiedEmail,
} from "../spine/types.js";

// Fixture: a classified email with sensible defaults, overridable per axis.
function email(o: Partial<{
  id: string;
  sender: string;
  actionClass: ActionClass;
  actionType: ActionType;
  confidence: number;
  dueDate: string | null;
  importance: SenderImportance;
  receivedAt: string;
}> = {}): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id: o.id ?? "e1",
      threadId: o.id ?? "e1",
      from: { name: o.sender ?? "Sender", email: `${o.sender ?? "s"}@x.com` },
      subject: "s",
      snippet: "s",
      receivedAt: o.receivedAt ?? "2026-06-28T09:00:00Z",
      gmailLabelIds: [],
    },
    {
      actionClass: o.actionClass ?? "needs_action",
      actionType: o.actionType ?? "deadline",
      confidence: o.confidence ?? 0.7,
      evidence: "e",
      dueDate: o.dueDate === undefined ? null : o.dueDate,
      senderImportance: o.importance ?? "normal",
    },
  );
}

const NOW = new Date("2026-07-01T00:00:00Z");

// Emails in the Nth group (satisfies noUncheckedIndexedAccess).
function ids(vm: ViewModel, n = 0): string[] {
  const g = vm.groups[n];
  if (!g) throw new Error(`no group at index ${n}`);
  return g.emails.map((e) => e.id);
}

describe("applyViewSpec — filter", () => {
  it("default spec keeps only the action queue classes", () => {
    const emails = [
      email({ id: "a", actionClass: "needs_reply" }),
      email({ id: "b", actionClass: "fyi" }),
      email({ id: "c", actionClass: "ignore" }),
      email({ id: "d", actionClass: "needs_action" }),
    ];
    const vm = applyViewSpec(DEFAULT_VIEW_SPEC, emails, NOW);
    expect(vm.total).toBe(2);
    expect(ids(vm).sort()).toEqual(["a", "d"]);
  });

  it("dueWithinDays excludes undated and out-of-window emails", () => {
    const spec: ViewSpec = { ...DEFAULT_VIEW_SPEC, filter: { dueWithinDays: 7 } };
    const emails = [
      email({ id: "soon", dueDate: "2026-07-03" }),
      email({ id: "far", dueDate: "2026-07-20" }),
      email({ id: "past", dueDate: "2026-06-25" }),
      email({ id: "undated", dueDate: null }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(ids(vm)).toEqual(["soon"]);
  });

  it("overdue keeps only dated emails before now", () => {
    const spec: ViewSpec = { ...DEFAULT_VIEW_SPEC, filter: { overdue: true } };
    const emails = [
      email({ id: "past", dueDate: "2026-06-25" }),
      email({ id: "today", dueDate: "2026-07-01" }),
      email({ id: "future", dueDate: "2026-07-03" }),
      email({ id: "undated", dueDate: null }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(ids(vm)).toEqual(["past"]);
  });

  it("hasDueDate=false keeps only undated emails", () => {
    const spec: ViewSpec = { ...DEFAULT_VIEW_SPEC, filter: { hasDueDate: false } };
    const emails = [email({ id: "dated", dueDate: "2026-07-03" }), email({ id: "no", dueDate: null })];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(ids(vm)).toEqual(["no"]);
  });

  it("treats invalid persisted due dates as undated for filtering", () => {
    const spec: ViewSpec = { ...DEFAULT_VIEW_SPEC, filter: { hasDueDate: false } };
    const bad = email({ id: "bad", dueDate: null });
    bad.classification.dueDate = "TBD";
    const vm = applyViewSpec(spec, [bad, email({ id: "dated", dueDate: "2026-07-03" })], NOW);
    expect(ids(vm)).toEqual(["bad"]);
  });
});

describe("applyViewSpec — group + order", () => {
  it("groups by actionClass in priority order", () => {
    const spec: ViewSpec = {
      ...DEFAULT_VIEW_SPEC,
      filter: {},
      groupBy: "actionClass",
    };
    const emails = [
      email({ id: "fyi", actionClass: "fyi" }),
      email({ id: "reply", actionClass: "needs_reply" }),
      email({ id: "action", actionClass: "needs_action" }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(vm.groups.map((g) => g.key)).toEqual(["needs_reply", "needs_action", "fyi"]);
    expect(vm.groups[0]?.label).toBe("Needs reply");
  });

  it("groups by dueDate chronologically with undated last", () => {
    const spec: ViewSpec = { ...DEFAULT_VIEW_SPEC, filter: {}, groupBy: "dueDate" };
    const emails = [
      email({ id: "u", dueDate: null }),
      email({ id: "late", dueDate: "2026-07-10" }),
      email({ id: "early", dueDate: "2026-07-02" }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(vm.groups.map((g) => g.key)).toEqual(["2026-07-02", "2026-07-10", "undated"]);
  });

  it("groups invalid persisted due dates into the undated bucket", () => {
    const spec: ViewSpec = { ...DEFAULT_VIEW_SPEC, filter: {}, groupBy: "dueDate" };
    const bad = email({ id: "bad", dueDate: null });
    bad.classification.dueDate = "TBD";
    const vm = applyViewSpec(spec, [email({ id: "dated", dueDate: "2026-07-02" }), bad], NOW);
    expect(vm.groups.map((g) => g.key)).toEqual(["2026-07-02", "undated"]);
    expect(vm.groups[1]?.label).toBe("No date");
  });
});

describe("applyViewSpec — sort within a group", () => {
  it("sorts by dueDate ascending, undated last regardless of direction", () => {
    const spec: ViewSpec = {
      ...DEFAULT_VIEW_SPEC,
      filter: {},
      groupBy: "none",
      sort: { field: "dueDate", direction: "asc" },
    };
    const emails = [
      email({ id: "u", dueDate: null }),
      email({ id: "late", dueDate: "2026-07-10" }),
      email({ id: "early", dueDate: "2026-07-02" }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(ids(vm)).toEqual(["early", "late", "u"]);
  });

  it("sorts by sender name ascending", () => {
    const spec: ViewSpec = {
      ...DEFAULT_VIEW_SPEC,
      filter: {},
      groupBy: "none",
      sort: { field: "sender", direction: "asc" },
    };
    const emails = [
      email({ id: "z", sender: "Zara" }),
      email({ id: "a", sender: "Aaron" }),
      email({ id: "m", sender: "Mona" }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(ids(vm)).toEqual(["a", "m", "z"]);
  });

  it("sorts by confidence descending", () => {
    const spec: ViewSpec = {
      ...DEFAULT_VIEW_SPEC,
      filter: {},
      groupBy: "none",
      sort: { field: "confidence", direction: "desc" },
    };
    const emails = [
      email({ id: "lo", confidence: 0.4 }),
      email({ id: "hi", confidence: 0.95 }),
      email({ id: "mid", confidence: 0.7 }),
    ];
    const vm = applyViewSpec(spec, emails, NOW);
    expect(ids(vm)).toEqual(["hi", "mid", "lo"]);
  });
});
