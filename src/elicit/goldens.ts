import { readFile } from "node:fs/promises";
import { z } from "zod";
import { compileInterview } from "./compile.js";
import { HUBSPOT_STUB_TREE } from "./question-tree.js";
import { answerStep, createInterviewSession } from "./session.js";
import type { QuestionTree } from "./types.js";

const AnswerValue = z.union([z.string(), z.array(z.string())]);

export const GoldenRow = z.object({
  id: z.string().min(1),
  answers: z.record(AnswerValue),
  expected: z.object({
    title: z.string().min(1),
    defaultViewId: z.string().min(1),
    views: z.array(z.string()).min(1),
    actions: z.array(z.string()).default([]),
  }),
});
export type GoldenRow = z.infer<typeof GoldenRow>;

export interface GoldenResult {
  id: string;
  passed: boolean;
  reasons: string[];
}

export interface GoldenSummary {
  total: number;
  passed: number;
  rate: number;
  results: GoldenResult[];
}

export async function loadGoldenRows(path: string): Promise<GoldenRow[]> {
  const raw = await readFile(path, "utf8");
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      try {
        return GoldenRow.parse(JSON.parse(line));
      } catch (err) {
        throw new Error(`Golden ${path}:${i + 1} is invalid: ${err instanceof Error ? err.message : String(err)}`);
      }
    });
}

export function evaluateGoldens(rows: readonly GoldenRow[], tree: QuestionTree = HUBSPOT_STUB_TREE): GoldenSummary {
  const results = rows.map((row) => evaluateGolden(row, tree));
  const passed = results.filter((result) => result.passed).length;
  return { total: rows.length, passed, rate: rows.length === 0 ? 0 : passed / rows.length, results };
}

function evaluateGolden(row: GoldenRow, tree: QuestionTree): GoldenResult {
  let session = createInterviewSession(tree, { sessionId: row.id });
  for (const step of tree.steps) {
    const value = row.answers[step.id];
    if (value !== undefined) session = answerStep(session, step.id, value, new Date("2026-07-05T00:00:00Z"));
  }

  const compiled = compileInterview(tree, session);
  const reasons: string[] = [];
  if (compiled.fallbackUsed) reasons.push("compiled through fallback");
  if (compiled.failedViews.length > 0) reasons.push(`failed views: ${compiled.failedViews.map((v) => v.id).join(", ")}`);
  if (compiled.spec.title !== row.expected.title) reasons.push(`title ${compiled.spec.title}`);
  if (compiled.spec.defaultViewId !== row.expected.defaultViewId) {
    reasons.push(`defaultViewId ${compiled.spec.defaultViewId}`);
  }

  const viewIds = compiled.spec.views.map((view) => view.id);
  if (!sameList(viewIds, row.expected.views)) reasons.push(`views ${viewIds.join(",")}`);

  const actionNames = compiled.spec.actions.map((action) => action.name);
  if (!sameList(actionNames, row.expected.actions)) reasons.push(`actions ${actionNames.join(",")}`);

  return { id: row.id, passed: reasons.length === 0, reasons };
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
