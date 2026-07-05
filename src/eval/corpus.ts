import { readFile } from "node:fs/promises";
import { z } from "zod";
import { ActionClass, makeEmailMeta } from "../spine/types.js";
import type { RawMessage } from "../ingest/types.js";

// ============================================================================
// Eval corpus — the frozen, hand-labeled ground truth (design T2 / "The
// Assignment"). Each line: an email + the human label. The corpus is the only
// thing that lets ">95% recall" be a number instead of a wish, and it is frozen
// (exported, not re-fetched) so deleted Gmail messages don't break replay.
// ============================================================================

const LabeledRow = z.object({
  vendorId: z.string().min(1).default("gmail"),
  id: z.string(),
  from: z.object({ name: z.string(), email: z.string() }),
  subject: z.string(),
  body: z.string(),
  receivedAt: z.string(),
  gmailLabelIds: z.array(z.string()).default([]),
  threadContext: z
    .array(z.object({ from: z.string(), body: z.string() }))
    .default([]),
  label: ActionClass,
});
export type LabeledRow = z.infer<typeof LabeledRow>;

export interface CorpusEntry {
  vendorId: string;
  message: RawMessage;
  label: ActionClass;
}

export async function loadCorpus(path: string): Promise<CorpusEntry[]> {
  const raw = await readFile(path, "utf8");
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);

  return lines.map((line, i) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`Corpus ${path}:${i + 1} is not valid JSON`);
    }
    const row = LabeledRow.parse(parsed);
    const message: RawMessage = {
      meta: makeEmailMeta({
        id: row.id,
        threadId: row.id,
        from: row.from,
        subject: row.subject,
        snippet: row.body.slice(0, 120),
        receivedAt: row.receivedAt,
        gmailLabelIds: row.gmailLabelIds,
      }),
      body: row.body,
      threadContext: row.threadContext,
    };
    return { vendorId: row.vendorId, message, label: row.label };
  });
}
