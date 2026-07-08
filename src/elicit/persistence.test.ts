import { beforeEach, describe, expect, it } from "vitest";
import { defaultAppSpec } from "../appspec/types.js";
import { createInterviewSession } from "./session.js";
import { HUBSPOT_STUB_TREE } from "./question-tree.js";
import {
  clearInterviewSession,
  loadAppSpec,
  loadInterviewSession,
  loadOverlay,
  saveAppSpec,
  saveInterviewSession,
  saveOverlay,
} from "./persistence.js";

describe("elicit persistence", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips interview sessions and app specs through zod", () => {
    const session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1" });
    const spec = defaultAppSpec("hubspot", "HubSpot app");

    saveInterviewSession(session);
    saveAppSpec(spec);

    expect(loadInterviewSession("hubspot")).toEqual(session);
    expect(loadAppSpec("hubspot")).toEqual(spec);
  });

  it("clears invalid session JSON on load", () => {
    localStorage.setItem("morphic.elicit.session.hubspot", JSON.stringify({ vendorId: "hubspot" }));

    expect(loadInterviewSession("hubspot")).toBeNull();
    expect(localStorage.getItem("morphic.elicit.session.hubspot")).toBeNull();
  });

  it("round-trips overlays and drops corrupt overlay state", () => {
    saveOverlay("hubspot", [{ id: "r1", kind: "rename-view", viewId: "queue", label: "Queue" }]);
    expect(loadOverlay("hubspot")).toEqual([{ id: "r1", kind: "rename-view", viewId: "queue", label: "Queue" }]);

    localStorage.setItem("morphic.appspec.overlay.hubspot", "{not json");
    expect(loadOverlay("hubspot")).toEqual([]);
  });

  it("clears sessions explicitly", () => {
    saveInterviewSession(createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1" }));
    clearInterviewSession("hubspot");
    expect(loadInterviewSession("hubspot")).toBeNull();
  });
});
