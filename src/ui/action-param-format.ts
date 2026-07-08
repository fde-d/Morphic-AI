import type { ActionParam } from "../manifest/schema.js";

const KNOWN_ENUM_LABELS: Record<string, string> = {
  appointmentscheduled: "Appointment scheduled",
  qualifiedtobuy: "Qualified to buy",
  presentationscheduled: "Presentation scheduled",
  decisionmakerboughtin: "Decision maker bought in",
  contractsent: "Contract sent",
  closedwon: "Closed won",
  closedlost: "Closed lost",
};

export interface EnumParamChip {
  value: string;
  label: string;
}

export function enumParamChips(param: ActionParam): EnumParamChip[] {
  if (param.type !== "enum" || !param.values) return [];
  return param.values.map((value) => ({ value, label: enumValueLabel(value) }));
}

export function enumValueLabel(value: string): string {
  const known = KNOWN_ENUM_LABELS[value.toLowerCase()];
  if (known) return known;
  return value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}
