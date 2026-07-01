import { z } from "zod";

// The write actions a user can take on a queued email (T7).
//   done    → archive + mark read (remove from Gmail inbox, drop from spine)
//   archive → archive only (remove from Gmail inbox, drop from spine)
//   snooze  → spine-only: hide until a time, then re-surface. Gmail has no
//             native snooze, so this never touches Gmail.
export const ActionKind = z.enum(["done", "archive", "snooze"]);
export type ActionKind = z.infer<typeof ActionKind>;

// Gmail label deltas for the write-back actions. Snooze is absent by design —
// it mutates only the spine.
export const LABEL_DELTA: Record<"done" | "archive", { add: string[]; remove: string[] }> = {
  done: { add: [], remove: ["INBOX", "UNREAD"] },
  archive: { add: [], remove: ["INBOX"] },
};

// Default snooze window when the caller doesn't specify one: one day.
export const DEFAULT_SNOOZE_MS = 24 * 60 * 60 * 1000;

export function defaultSnoozeUntil(now: Date = new Date()): string {
  return new Date(now.getTime() + DEFAULT_SNOOZE_MS).toISOString();
}
