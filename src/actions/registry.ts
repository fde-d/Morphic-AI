import { z } from "zod";
import type { ActionDef, ActionParam, VendorManifest } from "../manifest/schema.js";

// ============================================================================
// The engine action registry (fde-engine.md E4). Vendor-agnostic: a connector
// declares its writes in the manifest (name, safety tier, target object, params,
// executorRef — the JSON↔code seam), and registers one code executor per
// executorRef here. `run` is the single choke point that turns a requested
// action name + params into a vendor write:
//
//   1. resolve the ActionDef by name           → unknown_action
//   2. enforce safety === "safe-write"          → unsafe   (destructive writes
//                                                            do not exist in v1)
//   3. resolve the executor by executorRef      → no_executor
//   4. validate params against ActionDef.params → bad_params
//   5. run the executor
//
// The registry owns policy (lookup, safety gate, param validation); executors
// own the vendor write AND any spine effect (Gmail's done/archive drop the item,
// snooze stamps it; HubSpot's create-task/add-note create new objects). Item
// resolution is therefore an executor concern, not the engine's — a "not_found"
// error is raised by executors that operate on an existing spine item.
// ============================================================================

export type ActionErrorCode = "not_found" | "unknown_action" | "no_executor" | "bad_params" | "unsafe";

export class ActionError extends Error {
  constructor(
    readonly code: ActionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ActionError";
  }
}

// What an executor receives. Pre-bound executors close over their vendor deps
// (Gmail store+writer, HubSpot writer); the invocation carries only the
// request-specific bits. `itemId` targets an existing spine item when the action
// operates on one (Gmail); id-based vendor writes (HubSpot) read ids from params.
export interface ActionInvocation {
  itemId?: string;
  params: Record<string, unknown>;
  now: Date;
}

// Free-form per action (e.g. { snoozedUntil } for snooze, { taskId } for
// create-task). `run` merges { action, target } on top before returning.
export type ActionExecutor = (inv: ActionInvocation) => Promise<Record<string, unknown>>;

export interface ActionOutcome {
  action: string;
  target: string;
  [key: string]: unknown;
}

// Just the slice of a manifest the registry needs — so tests (and the Gmail
// path) can build a registry from a fixture without a full validated manifest.
export type ActionSource = Pick<VendorManifest, "vendorId" | "actions">;

export class ActionRegistry {
  private readonly byRef = new Map<string, ActionExecutor>();

  constructor(private readonly source: ActionSource) {}

  register(executorRef: string, exec: ActionExecutor): this {
    this.byRef.set(executorRef, exec);
    return this;
  }

  actionDef(name: string): ActionDef | undefined {
    return this.source.actions.find((a) => a.name === name);
  }

  async run(
    name: string,
    inv: { itemId?: string; params?: Record<string, unknown>; now?: Date } = {},
  ): Promise<ActionOutcome> {
    const def = this.actionDef(name);
    if (!def) {
      throw new ActionError("unknown_action", `No action "${name}" in the ${this.source.vendorId} manifest.`);
    }
    if (def.safety !== "safe-write") {
      throw new ActionError(
        "unsafe",
        `Action "${name}" is "${def.safety}", not safe-write; the registry executes safe writes only.`,
      );
    }
    const exec = this.byRef.get(def.executorRef);
    if (!exec) {
      throw new ActionError(
        "no_executor",
        `Action "${name}" names executor "${def.executorRef}", which is not registered on the ${this.source.vendorId} registry.`,
      );
    }

    const parsed = paramSchema(def.params).safeParse(inv.params ?? {});
    if (!parsed.success) {
      const detail = parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
      throw new ActionError("bad_params", `Invalid params for "${name}": ${detail}`);
    }

    const result = await exec({ itemId: inv.itemId, params: parsed.data, now: inv.now ?? new Date() });
    return { action: name, target: def.target, ...result };
  }
}

// Build a zod object schema from the manifest's declared params. Unknown keys
// are stripped (lenient); declared params are type-checked (strict). enum params
// are constrained to their `values`, everything else lands on a string.
function paramSchema(params: readonly ActionParam[]): z.ZodType<Record<string, unknown>> {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const p of params) {
    let base: z.ZodTypeAny;
    if (p.type === "number") {
      base = z.number();
    } else if (p.type === "enum" && p.values) {
      base = z.enum(p.values as [string, ...string[]]);
    } else {
      // string | date | id | enum-without-values — all carried as strings.
      base = z.string();
    }
    shape[p.name] = p.required ? base : base.optional();
  }
  return z.object(shape) as z.ZodType<Record<string, unknown>>;
}
