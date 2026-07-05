import type { RawMessage } from "../ingest/types.js";
import { Classification } from "../spine/types.js";

// ============================================================================
// Pre-filter — cost control that is SAFE for recall.
//
// Decision (design / codex, hard rule): the pre-filter may AUTO-INCLUDE obvious
// action emails (skip the LLM, save cost) but it must NEVER EXCLUDE. An excluded
// message would never reach the classifier = a silent miss = the exact 20%-grade
// failure we exist to prevent. So the only outcomes are:
//   - auto_include : confidently action; skip the LLM.
//   - needs_llm    : everything else; the LLM decides.
// There is deliberately no "auto_exclude".
// ============================================================================

export type PrefilterResult = "auto_include" | "needs_llm";

// Cheap, high-precision signals that an email needs action. Tuned for precision,
// NOT recall — a miss here just means the LLM gets a turn, which is the safe
// direction. Keep these conservative.
const DIRECT_QUESTION = /\b(can you|could you|would you|please (send|confirm|reply|complete|submit)|let me know|get back to me|your (response|reply|confirmation) (is )?(needed|required))\b/i;
const DEADLINE_HINT = /\b(due|deadline|by (mon|tue|wed|thu|fri|sat|sun|tomorrow|today|\d)|before (the )?\d|no later than|expires?)\b/i;
const ACTION_LABELS = new Set(["IMPORTANT", "STARRED"]);

export function prefilter(msg: RawMessage): PrefilterResult {
  const hay = `${msg.meta.subject}\n${msg.body}`;

  // A direct question AND a deadline cue together is a near-certain action item.
  // Two independent signals keeps precision high so we don't auto-include noise.
  if (DIRECT_QUESTION.test(hay) && DEADLINE_HINT.test(hay)) {
    return "auto_include";
  }

  // Gmail already flagged it important AND there's a question — trust it as action.
  const importantLabel = msg.meta.gmailLabelIds.some((l) => ACTION_LABELS.has(l));
  if (importantLabel && DIRECT_QUESTION.test(hay)) {
    return "auto_include";
  }

  // Everything else goes to the LLM. We never drop a message here.
  return "needs_llm";
}

// The verdict for a prefilter "auto_include": a confident action item that skips
// the LLM. Shared by every Classifier (Claude + Mock) so the auto-include policy
// lives in exactly one place — before E3 this object was duplicated verbatim in
// both classifiers and could silently drift (eng review finding 3).
export function autoIncludeVerdict(msg: RawMessage): Classification {
  return Classification.parse({
    actionClass: "needs_action",
    actionType: "other",
    confidence: 0.9,
    evidence: msg.meta.subject.slice(0, 200),
    dueDate: null,
    senderImportance: "high",
  });
}
