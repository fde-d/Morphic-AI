import type { InterviewAnswer, InterviewSession, QuestionStep, QuestionTree } from "./types.js";
import { InterviewSession as InterviewSessionSchema } from "./types.js";

export function createInterviewSession(
  tree: QuestionTree,
  opts: { sessionId?: string; mode?: InterviewSession["mode"] } = {},
): InterviewSession {
  return InterviewSessionSchema.parse({
    sessionId: opts.sessionId ?? `interview-${Date.now().toString(36)}`,
    vendorId: tree.vendorId,
    treeVersion: tree.treeVersion,
    mode: opts.mode ?? "skeleton",
    answers: [],
  });
}

export function answerStep(
  session: InterviewSession,
  stepId: string,
  value: string | string[],
  now = new Date(),
): InterviewSession {
  const raw = Array.isArray(value) ? value.join(", ") : value;
  return replaceAnswer(session, {
    stepId,
    value,
    raw: raw.trim() || "(blank)",
    skipped: false,
    updatedAt: now.toISOString(),
  });
}

export function skipStep(session: InterviewSession, stepId: string, now = new Date()): InterviewSession {
  return replaceAnswer(session, {
    stepId,
    value: "",
    raw: "Skipped - assumed default",
    skipped: true,
    updatedAt: now.toISOString(),
  });
}

export function answerMap(session: InterviewSession): Map<string, InterviewAnswer> {
  return new Map(session.answers.map((answer) => [answer.stepId, answer]));
}

export function currentStep(tree: QuestionTree, session: InterviewSession): QuestionStep | null {
  const answered = answerMap(session);
  return tree.steps.find((step) => !answered.has(step.id)) ?? null;
}

export function completedStepCount(tree: QuestionTree, session: InterviewSession): number {
  const answered = answerMap(session);
  return tree.steps.filter((step) => answered.has(step.id)).length;
}

export function isComplete(tree: QuestionTree, session: InterviewSession): boolean {
  return currentStep(tree, session) === null;
}

function replaceAnswer(session: InterviewSession, answer: InterviewAnswer): InterviewSession {
  const next = session.answers.filter((a) => a.stepId !== answer.stepId);
  next.push(answer);
  return InterviewSessionSchema.parse({ ...session, answers: next });
}
