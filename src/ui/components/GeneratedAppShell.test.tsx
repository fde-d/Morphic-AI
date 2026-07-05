import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HUBSPOT_WRITE_ACTIONS } from "../../connectors/hubspot/executors.js";
import { defaultAppSpec, type AppSpec } from "../../appspec/types.js";
import { Classification, toClassifiedEmail, type ClassifiedEmail } from "../../spine/types.js";
import { GeneratedAppShell } from "./GeneratedAppShell.js";

function email(): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id: "m1",
      threadId: "t1",
      from: { name: "Mira CRM", email: "mira@example.com" },
      subject: "ACME close date moved",
      snippet: "Please update the close plan.",
      receivedAt: "2026-07-05T12:00:00Z",
      gmailLabelIds: [],
    },
    Classification.parse({
      actionClass: "needs_action",
      actionType: "deadline",
      confidence: 0.91,
      evidence: "Please update the close plan.",
      dueDate: "2026-07-08T12:00:00Z",
      senderImportance: "high",
    }),
  );
}

function spec(): AppSpec {
  return {
    ...defaultAppSpec("hubspot", "HubSpot close plan"),
    actions: [{ name: "update-deal-stage", label: "Move deal", params: { stage: "closedwon" } }],
  };
}

describe("GeneratedAppShell", () => {
  it("renders generated views, warnings, action enum chips, and revise/refine controls", async () => {
    const onRefine = vi.fn();
    const onRevise = vi.fn();
    render(
      <GeneratedAppShell
        spec={spec()}
        emails={[email()]}
        actionDefs={HUBSPOT_WRITE_ACTIONS}
        failedViews={[{ id: "bad-view", label: "Broken view", reason: "Invalid filter" }]}
        overlayDrops={[{ opId: "rename-old-view", reason: "View no longer exists" }]}
        onRefine={onRefine}
        onRevise={onRevise}
      />,
    );

    expect(screen.getByRole("heading", { name: /hubspot close plan/i })).toBeInTheDocument();
    expect(screen.getByText(/1 view could not compile/i)).toBeInTheDocument();
    expect(screen.getByText(/1 refinement no longer applied/i)).toBeInTheDocument();
    expect(screen.getByText(/move deal/i)).toBeInTheDocument();
    expect(screen.getByText(/closed won/i)).toBeInTheDocument();
    expect(screen.getByText(/acme close date moved/i)).toBeInTheDocument();

    await userEvent.type(
      screen.getByRole("textbox", { name: /reshape your inbox/i }),
      "rename this to close risks",
    );
    await userEvent.click(screen.getByRole("button", { name: /apply view/i }));
    expect(onRefine).toHaveBeenCalledWith("rename this to close risks", "queue");

    await userEvent.click(screen.getByRole("button", { name: /revise spec/i }));
    expect(onRevise).toHaveBeenCalledOnce();
  });
});
