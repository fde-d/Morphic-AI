import { describe, expect, it } from "vitest";
import { ActionRegistry, type ActionSource } from "../../actions/registry.js";
import { HUBSPOT_WRITE_ACTIONS, registerHubSpotActions } from "./executors.js";
import { hubspotCodeBinding } from "./manifest-binding.js";
import { MockHubSpotWriter } from "./write-port.js";

// A Tier-3 HubSpot action source, hand-built from the code's own action defs.
// (The bundled hubspot manifest stays Tier 0 until HubSpot taxonomy/fieldCatalog
// land — E3/E5 — so this proves the write wiring without those.)
const SOURCE: ActionSource = { vendorId: "hubspot", actions: HUBSPOT_WRITE_ACTIONS };
const NOW = new Date("2026-07-05T12:00:00Z");

function setup() {
  const writer = new MockHubSpotWriter();
  const reg = registerHubSpotActions(new ActionRegistry(SOURCE), writer);
  return { writer, reg };
}

describe("HubSpot executors", () => {
  it("create-task: calls createTask with subject + defaulted dueDate, returns taskId", async () => {
    const { writer, reg } = setup();
    const out = await reg.run("create-task", { params: { subject: "Follow up with Acme" }, now: NOW });
    expect(writer.calls).toEqual([
      {
        op: "createTask",
        input: { subject: "Follow up with Acme", body: undefined, dueDate: NOW.toISOString(), associatedContactId: undefined },
      },
    ]);
    expect(out).toMatchObject({ action: "create-task", target: "tasks", taskId: "task-1" });
  });

  it("create-task: passes body + contactId + explicit dueDate through", async () => {
    const { writer, reg } = setup();
    await reg.run("create-task", {
      params: { subject: "s", body: "notes", dueDate: "2026-08-01T00:00:00Z", contactId: "c-9" },
      now: NOW,
    });
    expect(writer.calls[0]?.input).toEqual({
      subject: "s",
      body: "notes",
      dueDate: "2026-08-01T00:00:00Z",
      associatedContactId: "c-9",
    });
  });

  it("add-note: attaches a note to a deal, returns noteId", async () => {
    const { writer, reg } = setup();
    const out = await reg.run("add-note", { params: { dealId: "d-1", body: "left voicemail" }, now: NOW });
    expect(writer.calls).toEqual([
      { op: "addNote", input: { dealId: "d-1", body: "left voicemail", at: NOW.toISOString() } },
    ]);
    expect(out).toMatchObject({ action: "add-note", target: "deals", noteId: "note-1" });
  });

  it("update-deal-stage: patches the deal, echoes dealId + stage", async () => {
    const { writer, reg } = setup();
    const out = await reg.run("update-deal-stage", { params: { dealId: "d-2", stage: "closedwon" } });
    expect(writer.calls).toEqual([{ op: "updateDealStage", input: { dealId: "d-2", stage: "closedwon" } }]);
    expect(out).toMatchObject({ action: "update-deal-stage", target: "deals", dealId: "d-2", stage: "closedwon" });
  });

  it("update-deal-stage: rejects stages outside the declared enum before touching the writer", async () => {
    const { writer, reg } = setup();
    await expect(
      reg.run("update-deal-stage", { params: { dealId: "d-2", stage: "made-up-stage" } }),
    ).rejects.toMatchObject({ code: "bad_params" });
    expect(writer.calls).toHaveLength(0);
  });

  it("rejects missing required params before touching the writer", async () => {
    const { writer, reg } = setup();
    await expect(reg.run("create-task", { params: {} })).rejects.toMatchObject({ code: "bad_params" });
    expect(writer.calls).toHaveLength(0);
  });

  it("every declared executorRef is registered in the code binding (JSON↔code seam)", () => {
    const bound = hubspotCodeBinding().executors;
    for (const a of HUBSPOT_WRITE_ACTIONS) {
      expect(bound.has(a.executorRef)).toBe(true);
    }
  });
});
