import { describe, expect, it } from "vitest";
import { compileInterview } from "./compile.js";
import { HUBSPOT_STUB_TREE } from "./question-tree.js";
import { answerStep, createInterviewSession } from "./session.js";

const NOW = new Date("2026-07-05T12:00:00Z");

function answeredSession() {
  let session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1" });
  session = answerStep(session, "workflow", "pipeline", NOW);
  session = answerStep(session, "hero", "deadlines", NOW);
  session = answerStep(session, "actions", ["add-note", "update-deal-stage"], NOW);
  return session;
}

describe("compileInterview", () => {
  it("compiles stored answers into a schema-valid multi-view app-spec", () => {
    const result = compileInterview(HUBSPOT_STUB_TREE, answeredSession());

    expect(result.fallbackUsed).toBe(false);
    expect(result.failedViews).toEqual([]);
    expect(result.spec.vendorId).toBe("hubspot");
    expect(result.spec.defaultViewId).toBe("deadlines");
    expect(result.spec.views.map((view) => view.id)).toEqual(["deadlines", "followups"]);
    expect(result.spec.actions.map((action) => action.name)).toEqual(["add-note", "update-deal-stage"]);
    expect(result.spec.actions.find((action) => action.name === "update-deal-stage")?.params).toEqual({
      stage: "closedwon",
    });
  });

  it("applies persisted overlay ops after recompiling from answers", () => {
    const result = compileInterview(HUBSPOT_STUB_TREE, answeredSession(), [
      { id: "rename-1", kind: "rename-view", viewId: "deadlines", label: "Close dates" },
    ]);

    expect(result.spec.views.find((view) => view.id === "deadlines")?.label).toBe("Close dates");
    expect(result.overlayDrops).toEqual([]);
  });

  it("falls back when the session belongs to an old tree version", () => {
    const session = { ...answeredSession(), treeVersion: "old" };
    const result = compileInterview(HUBSPOT_STUB_TREE, session);

    expect(result.fallbackUsed).toBe(true);
    expect(result.failedViews[0]?.id).toBe("session");
  });
});
