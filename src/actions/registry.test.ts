import { describe, expect, it } from "vitest";
import type { ActionDef } from "../manifest/schema.js";
import { ActionError, ActionRegistry, type ActionSource } from "./registry.js";

const ACTIONS: ActionDef[] = [
  {
    name: "create-task",
    safety: "safe-write",
    target: "tasks",
    executorRef: "v.create-task",
    params: [
      { name: "subject", type: "string", required: true },
      { name: "priority", type: "enum", required: false, values: ["low", "high"] },
    ],
  },
  { name: "peek", safety: "read", target: "tasks", executorRef: "v.peek", params: [] },
];

function source(): ActionSource {
  return { vendorId: "vendor", actions: ACTIONS };
}

describe("ActionRegistry", () => {
  it("runs the executor and merges { action, target } onto its outcome", async () => {
    const reg = new ActionRegistry(source()).register("v.create-task", async ({ params }) => ({
      subject: params.subject,
    }));
    const out = await reg.run("create-task", { params: { subject: "call Acme" } });
    expect(out).toEqual({ action: "create-task", target: "tasks", subject: "call Acme" });
  });

  it("passes validated params and now through to the executor", async () => {
    const now = new Date("2026-07-05T00:00:00Z");
    let seen: { params: Record<string, unknown>; now: Date; itemId?: string } | undefined;
    const reg = new ActionRegistry(source()).register("v.create-task", async (inv) => {
      seen = inv;
      return {};
    });
    await reg.run("create-task", { itemId: "x", params: { subject: "s", priority: "high" }, now });
    expect(seen?.itemId).toBe("x");
    expect(seen?.params).toEqual({ subject: "s", priority: "high" });
    expect(seen?.now).toBe(now);
  });

  it("strips undeclared params but keeps declared ones", async () => {
    let seen: Record<string, unknown> | undefined;
    const reg = new ActionRegistry(source()).register("v.create-task", async ({ params }) => {
      seen = params;
      return {};
    });
    await reg.run("create-task", { params: { subject: "s", bogus: "drop me" } });
    expect(seen).toEqual({ subject: "s" });
  });

  it("throws unknown_action for a name not in the manifest", async () => {
    const reg = new ActionRegistry(source());
    await expect(reg.run("nope")).rejects.toMatchObject({ code: "unknown_action" });
    await expect(reg.run("nope")).rejects.toBeInstanceOf(ActionError);
  });

  it("throws unsafe for a non safe-write action", async () => {
    const reg = new ActionRegistry(source()).register("v.peek", async () => ({}));
    await expect(reg.run("peek")).rejects.toMatchObject({ code: "unsafe" });
  });

  it("throws no_executor when the executorRef is unregistered", async () => {
    const reg = new ActionRegistry(source()); // never registered v.create-task
    await expect(reg.run("create-task", { params: { subject: "s" } })).rejects.toMatchObject({
      code: "no_executor",
    });
  });

  it("throws bad_params when a required param is missing", async () => {
    const reg = new ActionRegistry(source()).register("v.create-task", async () => ({}));
    await expect(reg.run("create-task", { params: {} })).rejects.toMatchObject({ code: "bad_params" });
  });

  it("throws bad_params when an enum param is out of range", async () => {
    const reg = new ActionRegistry(source()).register("v.create-task", async () => ({}));
    await expect(
      reg.run("create-task", { params: { subject: "s", priority: "urgent" } }),
    ).rejects.toMatchObject({ code: "bad_params" });
  });

  it("propagates errors the executor throws (e.g. not_found)", async () => {
    const reg = new ActionRegistry(source()).register("v.create-task", () =>
      Promise.reject(new ActionError("not_found", "gone")),
    );
    await expect(reg.run("create-task", { params: { subject: "s" } })).rejects.toMatchObject({
      code: "not_found",
    });
  });
});
