import { z } from "zod";
import type { SpineStore } from "../spine/store.js";
import { GMAIL_MANIFEST } from "../manifest/gmail.js";
import type { GmailWriter } from "./writer.js";
import { ActionKind } from "./types.js";
import { ActionRegistry } from "./registry.js";
import { registerGmailActions } from "./gmail-executors.js";

// ============================================================================
// applyAction — the Gmail HTTP adapter over the engine action registry (E4).
// Its public contract (ActionRequest in, ActionResult out, ActionError on
// failure) is unchanged so server.ts and the client keep working; internally it
// now runs the same manifest-driven registry a second connector would. The
// Gmail verb IS the manifest action name (done/archive/snooze), so the request
// kind maps straight through; snoozeUntil becomes the manifest `until` param.
// ============================================================================

// Re-exported so existing importers (server.ts, tests) keep resolving it here.
export { ActionError } from "./registry.js";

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

export async function applyAction(
  deps: ActionDeps,
  req: ActionRequest,
  now: Date = new Date(),
): Promise<ActionResult> {
  const registry = registerGmailActions(new ActionRegistry(GMAIL_MANIFEST), deps);
  const params = req.kind === "snooze" && req.snoozeUntil ? { until: req.snoozeUntil } : {};
  const out = await registry.run(req.kind, { itemId: req.id, params, now });

  const result: ActionResult = { kind: req.kind, id: req.id };
  if (typeof out.snoozedUntil === "string") result.snoozedUntil = out.snoozedUntil;
  return result;
}
