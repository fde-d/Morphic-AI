import type { MvpRecord, MvpViewSpec } from "./types.js";

export interface MvpViewGroup {
  key: string;
  label: string;
  records: MvpRecord[];
}

export interface MvpViewModel {
  groups: MvpViewGroup[];
  total: number;
}

export function applyMvpView(spec: MvpViewSpec, input: readonly MvpRecord[]): MvpViewModel {
  const records = input
    .filter((record) => matches(record, spec))
    .map((record) => structuredClone(record))
    .sort(compare(spec));
  const grouped = new Map<string, MvpViewGroup>();

  for (const record of records) {
    const key = groupKey(record, spec.groupBy);
    const existing = grouped.get(key);
    if (existing) existing.records.push(record);
    else grouped.set(key, { key, label: humanize(key), records: [record] });
  }

  if (spec.groupBy === "none" && records.length === 0) {
    grouped.set("all", { key: "all", label: "All", records: [] });
  }

  return { groups: [...grouped.values()], total: records.length };
}

function matches(record: MvpRecord, spec: MvpViewSpec): boolean {
  const { filter } = spec;
  if (filter.attention !== undefined && record.judgment.attention !== filter.attention) {
    return false;
  }
  if (filter.hasDueDate !== undefined && Boolean(record.item.dueDate) !== filter.hasDueDate) {
    return false;
  }
  return true;
}

function groupKey(record: MvpRecord, groupBy: MvpViewSpec["groupBy"]): string {
  if (groupBy === "label") return record.judgment.label;
  if (groupBy === "status") return record.item.status ?? "no-status";
  return "all";
}

function compare(spec: MvpViewSpec): (a: MvpRecord, b: MvpRecord) => number {
  const direction = spec.direction === "asc" ? 1 : -1;
  return (a, b) => {
    if (spec.sortBy === "confidence") {
      return direction * (a.judgment.confidence - b.judgment.confidence);
    }
    const left = dateValue(spec.sortBy === "dueDate" ? a.item.dueDate : a.item.updatedAt);
    const right = dateValue(spec.sortBy === "dueDate" ? b.item.dueDate : b.item.updatedAt);
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return direction * (left - right);
  };
}

function dateValue(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function humanize(value: string): string {
  return value
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
