import { describe, expect, it } from "vitest";
import { AgentBudgetExceeded, MockInterviewAgent, safeFollowUp } from "./agent.js";
import { HUBSPOT_STUB_TREE } from "./question-tree.js";
import { answerStep, createInterviewSession } from "./session.js";

const step = HUBSPOT_STUB_TREE.steps[0]!;

describe("MockInterviewAgent", () => {
  it("adds a follow-up inside a skeleton step when agent mode is enabled", async () => {
    const session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1", mode: "agent" });
    const followUp = await new MockInterviewAgent().followUp(step, "Pipeline is stale", session);

    expect(followUp?.stepId).toBe("workflow");
    expect(followUp?.prompt).toMatch(/painful today/i);
  });

  it("returns null in skeleton mode", async () => {
    const session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1", mode: "skeleton" });
    await expect(new MockInterviewAgent().followUp(step, "Pipeline is stale", session)).resolves.toBeNull();
  });

  it("safeFollowUp degrades on budget exhaustion", async () => {
    let session = createInterviewSession(HUBSPOT_STUB_TREE, { sessionId: "s-1", mode: "agent" });
    session = answerStep(session, "workflow", "pipeline");

    const agent = new MockInterviewAgent(1);
    await expect(agent.followUp(step, "Pipeline is stale", session)).rejects.toBeInstanceOf(AgentBudgetExceeded);
    await expect(safeFollowUp(agent, step, "Pipeline is stale", session)).resolves.toBeNull();
  });
});
