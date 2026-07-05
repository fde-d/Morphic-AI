import { describe, expect, it } from "vitest";
import { compileInterview } from "./compile.js";
import { HUBSPOT_STUB_TREE } from "./question-tree.js";
import { answerStep, completedStepCount, createInterviewSession, currentStep, skipStep } from "./session.js";

const NOW = new Date("2026-07-05T12:00:00Z");

describe("interview session", () => {
  it("advances, skips, and revises answers by step id", () => {
    let session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1" });
    expect(currentStep(HUBSPOT_STUB_TREE, session)?.id).toBe("workflow");

    session = answerStep(session, "workflow", "pipeline", NOW);
    session = skipStep(session, "hero", NOW);
    expect(completedStepCount(HUBSPOT_STUB_TREE, session)).toBe(2);

    session = answerStep(session, "hero", "confidence", NOW);
    expect(session.answers.find((answer) => answer.stepId === "hero")?.skipped).toBe(false);
    expect(session.answers.find((answer) => answer.stepId === "hero")?.value).toBe("confidence");
  });

  it("recompiles from revised answers", () => {
    let session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1" });
    session = answerStep(session, "workflow", "pipeline", NOW);
    session = answerStep(session, "hero", "deadlines", NOW);
    session = answerStep(session, "actions", ["add-note"], NOW);

    const before = compileInterview(HUBSPOT_STUB_TREE, session).spec;
    session = answerStep(session, "hero", "replies", NOW);
    const after = compileInterview(HUBSPOT_STUB_TREE, session).spec;

    expect(before.defaultViewId).toBe("deadlines");
    expect(after.defaultViewId).toBe("waiting");
  });
});
