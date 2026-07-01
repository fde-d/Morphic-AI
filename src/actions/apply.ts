import { z } from "zod";
import type { SpineStore } from "../spine/store.js";
import type { GmailWriter } from "./writer.js";
import { ActionKind, LABEL_DELTA, defaultSnoozeUntil } from "./types.js";

// ============================================================================
// applyAction — the one place a write action mutates state. Orchestrates the
// Gmail write and the spine change in an order that stays consistent under
// failure: for done/archive the Gmail write happens FIRST, and the spine is
// only dropped once it succeeds. So a failed write (bad scope, auth, rate)
// leaves the email in the spine and throws, letting the client roll back its
// optimistic removal. Snooze is spine-only and never calls Gmail.
// ============================================================================

export interface ActionDeps {
  store: SpineStore;
  writer: GmailWriter;
}

export const ActionRequest = z.object({
  id: z.string().min(1),
  kind: ActionKind,
  // Only meaningful for snooze; ISO time to hide until. Defaults to +1 day.
  snoozeUntil: z.string().optional(),
});
export type ActionRequest = z.infer<typeof ActionRequest>;

export interface ActionResult {
  kind: ActionKind;
  id: string;
  // Set for snooze so the client knows when it will return.
  snoozedUntil?: string;
}

export class ActionError extends Error {
  constructor(
    readonly code: "not_found",
    message: string,
  ) {
    super(message);
    this.name = "ActionError";
  }
}

export async function applyAction(
  deps: ActionDeps,
  req: ActionRequest,
  now: Date = new Date(),
): Promise<ActionResult> {
  const email = deps.store.get(req.id);
  if (!email) throw new ActionError("not_found", `No email ${req.id} in the spine.`);

  if (req.kind === "snooze") {
    const until = req.snoozeUntil ?? defaultSnoozeUntil(now);
    deps.store.setSnooze(req.id, until);
    return { kind: "snooze", id: req.id, snoozedUntil: until };
  }

  // done / archive: Gmail first, then spine. Order is the reconcile guarantee.
  const delta = LABEL_DELTA[req.kind];
  await deps.writer.modifyThread(email.threadId, delta.add, delta.remove);
  deps.store.remove(req.id);
  return { kind: req.kind, id: req.id };
}
