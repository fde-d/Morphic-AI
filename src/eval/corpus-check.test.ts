import { describe, expect, it } from "vitest";
import { makeEmailMeta, type ActionClass } from "../spine/types.js";
import { assessCorpus } from "./corpus-check.js";
import type { CorpusEntry } from "./corpus.js";

function entry(id: string, label: ActionClass, body = "body"): CorpusEntry {
  return {
    vendorId: "gmail",
    label,
    message: {
      meta: makeEmailMeta({
        id,
        threadId: id,
        from: { name: "Sender", email: "sender@example.com" },
        subject: id,
        snippet: body,
        receivedAt: "2026-07-08T00:00:00Z",
        gmailLabelIds: [],
      }),
      body,
      threadContext: [],
    },
  };
}

describe("assessCorpus", () => {
  it("accepts a corpus that meets size and label coverage requirements", () => {
    const result = assessCorpus(
      [
        entry("r1", "needs_reply"),
        entry("a1", "needs_action"),
        entry("f1", "fyi"),
        entry("i1", "ignore"),
      ],
      { minRows: 4, minPerLabel: 1 },
    );

    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.counts.needs_reply).toBe(1);
  });

  it("reports duplicate ids, empty bodies, low row count, and missing labels", () => {
    const result = assessCorpus(
      [
        entry("same", "needs_reply"),
        entry("same", "needs_action", " "),
      ],
      { minRows: 4, minPerLabel: 1 },
    );

    expect(result.ok).toBe(false);
    expect(result.issues).toContain("duplicate id: same");
    expect(result.issues).toContain("same has an empty body");
    expect(result.issues).toContain("found 2 row(s), need 4");
    expect(result.issues).toContain("label fyi has 0 row(s), need 1");
    expect(result.issues).toContain("label ignore has 0 row(s), need 1");
  });
});
