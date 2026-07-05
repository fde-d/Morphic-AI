import { isActionRequired, type ActionClass } from "../spine/types.js";

// ============================================================================
// Metrics — recall is the headline (design success criteria). We collapse the
// 4-class problem to the binary that matters: "action required" (needs_reply /
// needs_action) vs "not". A false NEGATIVE here is the 20%-grade miss, so recall
// is the gate; precision is reported but advisory.
// ============================================================================

export interface EvalCase {
  id: string;
  vendorId?: string;
  predicted: ActionClass;
  actual: ActionClass;
}

export interface Metrics {
  total: number;
  // Binary "action required" confusion.
  truePositive: number;
  falsePositive: number;
  trueNegative: number;
  falseNegative: number;
  recall: number; // TP / (TP + FN) — the gate
  precision: number; // TP / (TP + FP)
  f1: number;
  // Exact 4-class agreement, for visibility.
  classAccuracy: number;
  // The misses that matter most: action emails the model called not-action.
  falseNegatives: EvalCase[];
}

export function computeMetrics(cases: EvalCase[]): Metrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let exact = 0;
  const falseNegatives: EvalCase[] = [];

  for (const c of cases) {
    if (c.predicted === c.actual) exact++;
    const predPos = isActionRequired(c.predicted);
    const actualPos = isActionRequired(c.actual);
    if (predPos && actualPos) tp++;
    else if (predPos && !actualPos) fp++;
    else if (!predPos && !actualPos) tn++;
    else {
      fn++;
      falseNegatives.push(c);
    }
  }

  const recall = safeDiv(tp, tp + fn);
  const precision = safeDiv(tp, tp + fp);
  const f1 = recall + precision === 0 ? 0 : (2 * recall * precision) / (recall + precision);

  return {
    total: cases.length,
    truePositive: tp,
    falsePositive: fp,
    trueNegative: tn,
    falseNegative: fn,
    recall,
    precision,
    f1,
    classAccuracy: safeDiv(exact, cases.length),
    falseNegatives,
  };
}

// 0/0 = 1 (vacuously perfect) so an empty positive set doesn't read as a failure.
function safeDiv(num: number, den: number): number {
  return den === 0 ? 1 : num / den;
}
