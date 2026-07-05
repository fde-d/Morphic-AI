import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultAppSpec } from "../../appspec/types.js";
import { HUBSPOT_STUB_TREE } from "../../elicit/question-tree.js";
import { answerStep, createInterviewSession } from "../../elicit/session.js";
import { InterviewPanel } from "./InterviewPanel.js";

describe("InterviewPanel", () => {
  it("captures a choice answer and lets the user skip the current step", async () => {
    const onAnswer = vi.fn();
    const onSkip = vi.fn();
    render(
      <InterviewPanel
        tree={HUBSPOT_STUB_TREE}
        session={createInterviewSession(HUBSPOT_STUB_TREE)}
        preview={defaultAppSpec("hubspot", "HubSpot preview")}
        agentNote="What makes this workflow painful today?"
        onAnswer={onAnswer}
        onSkip={onSkip}
        onBuild={vi.fn()}
      />,
    );

    expect(screen.getByText(/what makes this workflow painful/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /pipeline follow-up/i }));
    await userEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(onAnswer).toHaveBeenCalledWith("workflow", "pipeline");

    await userEvent.click(screen.getByRole("button", { name: /skip/i }));
    expect(onSkip).toHaveBeenCalledWith("workflow");
  });

  it("renders the ready state and builds the compiled app", async () => {
    const onBuild = vi.fn();
    let session = createInterviewSession(HUBSPOT_STUB_TREE);
    session = answerStep(session, "workflow", "pipeline");
    session = answerStep(session, "hero", "deadlines");
    session = answerStep(session, "actions", ["add-note"]);

    render(
      <InterviewPanel
        tree={HUBSPOT_STUB_TREE}
        session={session}
        preview={defaultAppSpec("hubspot", "HubSpot preview")}
        agentNote={null}
        onAnswer={vi.fn()}
        onSkip={vi.fn()}
        onBuild={onBuild}
      />,
    );

    expect(screen.getByText(/spec ready/i)).toBeInTheDocument();
    expect(screen.getByText(/real question-tree content can replace the stub/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /build app/i }));
    expect(onBuild).toHaveBeenCalledOnce();
  });
});
