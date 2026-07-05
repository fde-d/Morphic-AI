import type { SpineStore } from "../spine/store.js";
import type { ClassifiedEmail } from "../spine/types.js";
import type { GmailWriter } from "./writer.js";
import { LABEL_DELTA, defaultSnoozeUntil } from "./types.js";
import { ActionError, type ActionExecutor, type ActionRegistry } from "./registry.js";

// ============================================================================
// Gmail's write actions, re-registered through the engine registry (E4). These
// are the same three verbs the old hardcoded applyAction ran — done, archive,
// snooze — now expressed as executors bound to the Gmail deps and keyed by the
// executorRefs the Gmail manifest declares (gmail.done / gmail.archive /
// gmail.snooze).
//
// The reconcile guarantee is preserved: done/archive write to Gmail FIRST, and
// drop from the spine only once the write succeeds — so a failed write (bad
// scope, auth, rate) leaves the email in the spine and throws, letting the
// client roll back its optimistic removal. Snooze is spine-only, never Gmail.
// ============================================================================

export interface GmailActionDeps {
  store: SpineStore;
  writer: GmailWriter;
}

function requireEmail(store: SpineStore, id: string | undefined): ClassifiedEmail {
  const email = id ? store.get(id) : undefined;
  if (!email) throw new ActionError("not_found", `No email ${id ?? "(no id)"} in the spine.`);
  return email;
}

export function registerGmailActions(reg: ActionRegistry, deps: GmailActionDeps): ActionRegistry {
  const labelExec =
    (kind: "done" | "archive"): ActionExecutor =>
    async ({ itemId }) => {
      const email = requireEmail(deps.store, itemId);
      const delta = LABEL_DELTA[kind];
      await deps.writer.modifyThread(email.threadId, delta.add, delta.remove);
      deps.store.remove(email.id);
      return {};
    };

  return reg
    .register("gmail.done", labelExec("done"))
    .register("gmail.archive", labelExec("archive"))
    .register("gmail.snooze", async ({ itemId, params, now }) => {
      const email = requireEmail(deps.store, itemId);
      const until = (params.until as string | undefined) ?? defaultSnoozeUntil(now);
      deps.store.setSnooze(email.id, until);
      return { snoozedUntil: until };
    });
}
