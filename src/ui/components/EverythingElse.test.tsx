import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Classification, toClassifiedEmail } from "../../spine/types.js";
import type { ActionClass, ClassifiedEmail } from "../../spine/types.js";
import { EverythingElse } from "./EverythingElse.js";
import { EmptyState } from "./EmptyState.js";

function make(id: string, actionClass: ActionClass): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id,
      threadId: `t-${id}`,
      from: { name: `Sender ${id}`, email: `${id}@x.com` },
      subject: `Subject ${id}`,
      snippet: "…",
      receivedAt: "2026-07-01T00:00:00Z",
      gmailLabelIds: [],
    },
    Classification.parse({
      actionClass,
      actionType: null,
      confidence: 0.8,
      evidence: `evidence ${id}`,
      dueDate: null,
      senderImportance: "normal",
    }),
  );
}

describe("EverythingElse", () => {
  it("renders nothing when there is no FYI/ignore mail", () => {
    const { container } = render(<EverythingElse emails={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the count and hides the list until tapped, then reveals it", async () => {
    render(<EverythingElse emails={[make("a", "fyi"), make("b", "ignore")]} />);
    const toggle = screen.getByRole("button", { name: /everything else \(2\)/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Subject a")).not.toBeInTheDocument();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Subject a")).toBeInTheDocument();
    expect(screen.getByText("Subject b")).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("shows the caught-up success beat, not an error", () => {
    render(<EmptyState />);
    expect(screen.getByText(/all caught up/i)).toBeInTheDocument();
    expect(screen.queryByText(/no items found/i)).not.toBeInTheDocument();
  });
});
