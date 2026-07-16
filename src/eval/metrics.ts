import { POSITIVE_CLASSES, isActionRequired, type ClassificationLabel } from "../spine/types.js";

// Recall is the release gate. The default positive set covers the known
// action-required labels, while a vendor eval may provide a manifest-derived
// set for an independent taxonomy.
export interface EvalCase {
  id: string;
  vendorId?: string;
  predicted: ClassificationLabel;
  actual: ClassificationLabel;
}

export interface Metrics {
  total: number;
  truePositive: number;
  falsePositive: number;
  trueNegative: number;
  falseNegative: number;
  recall: number;
  precision: number;
  f1: number;
  classAccuracy: number;
  falseNegatives: EvalCase[];
}

export interface MetricsOptions {
  positiveLabels?: ReadonlySet<string>;
}

export function computeMetrics(cases: EvalCase[], opts: MetricsOptions = {}): Metrics {
  const positiveLabels = opts.positiveLabels ?? POSITIVE_CLASSES;
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let exact = 0;
  const falseNegatives: EvalCase[] = [];

  for (const c of cases) {
    if (c.predicted === c.actual) exact++;
    const predPos = isActionRequired(c.predicted, positiveLabels);
    const actualPos = isActionRequired(c.actual, positiveLabels);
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

function safeDiv(num: number, den: number): number {
  return den === 0 ? 1 : num / den;
}
