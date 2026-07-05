import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { loadCorpus } from "./corpus.js";

describe("loadCorpus", () => {
  it("defaults old rows to gmail and preserves explicit vendor ids", async () => {
    const dir = await mkdtemp(join(tmpdir(), "morphic-corpus-"));
    const path = join(dir, "corpus.jsonl");
    await writeFile(
      path,
      [
        JSON.stringify(row({ id: "gmail-1" })),
        JSON.stringify(row({ id: "hs-1", vendorId: "hubspot" })),
      ].join("\n"),
      "utf8",
    );

    const corpus = await loadCorpus(path);
    expect(corpus.map((entry) => entry.vendorId)).toEqual(["gmail", "hubspot"]);
  });
});

function row(overrides: { id: string; vendorId?: string }) {
  return {
    ...overrides,
    from: { name: "Sender", email: "sender@example.com" },
    subject: "Can you reply?",
    body: "Can you reply today?",
    receivedAt: "2026-07-05T12:00:00Z",
    label: "needs_reply",
  };
}
