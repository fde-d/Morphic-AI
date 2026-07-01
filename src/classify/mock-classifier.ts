import { Classification } from "../spine/types.js";
import type { RawMessage } from "../ingest/types.js";
import type { Classifier } from "./types.js";
import { prefilter } from "./prefilter.js";

// Deterministic, keyless classifier. Two jobs:
//   1. Let the eval harness + tests run end-to-end with no ANTHROPIC_API_KEY.
//   2. Act as a cheap baseline the real ClaudeClassifier must beat on the eval set.
// Intentionally simple keyword heuristics — NOT meant to hit the >95% recall gate.
export class MockClassifier implements Classifier {
  // eslint-disable-next-line @typescript-eslint/require-await
  async classify(msg: RawMessage): Promise<Classification> {
    if (prefilter(msg) === "auto_include") {
      return Classification.parse({
        actionClass: "needs_action",
        actionType: "other",
        confidence: 0.9,
        evidence: msg.meta.subject.slice(0, 200),
        dueDate: null,
        senderImportance: "high",
      });
    }

    const text = `${msg.meta.subject}\n${msg.body}`.toLowerCase();
    const evidence = firstSentence(msg.body) || msg.meta.subject;

    if (/\bunsubscribe\b|newsletter|% off|sale|promotion|no-?reply/.test(text)) {
      return verdict("ignore", null, 0.7, evidence);
    }
    if (/\?|can you|could you|let me know|get back to me|your (response|reply)/.test(text)) {
      return verdict("needs_reply", "reply", 0.65, evidence);
    }
    if (/\b(due|deadline|submit|complete|rsvp|form|confirm|sign|by (mon|tue|wed|thu|fri|tomorrow|today))\b/.test(text)) {
      return verdict("needs_action", "deadline", 0.6, evidence);
    }
    return verdict("fyi", null, 0.55, evidence);
  }
}

function verdict(
  actionClass: "needs_reply" | "needs_action" | "fyi" | "ignore",
  actionType: "reply" | "deadline" | "form" | "rsvp" | "other" | null,
  confidence: number,
  evidence: string,
): Classification {
  return Classification.parse({
    actionClass,
    actionType,
    confidence,
    evidence: evidence.slice(0, 200),
    dueDate: null,
    senderImportance: "normal",
  });
}

function firstSentence(body: string): string {
  const m = body.trim().match(/^.*?[.?!](\s|$)/);
  return (m ? m[0] : body).trim().slice(0, 200);
}
