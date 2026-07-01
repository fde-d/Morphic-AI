import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Classification, toClassifiedEmail } from "../../spine/types.js";
import type { ClassifiedEmail } from "../../spine/types.js";
import { ActionCard } from "./ActionCard.js";

function card(overrides: Partial<{ confidence: number; evidence: string }> = {}): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id: "x1",
      threadId: "t1",
      from: { name: "Prof. Ada Lovelace", email: "ada@uni.edu" },
      subject: "Please confirm your exam slot",
      snippet: "…",
      receivedAt: "2026-07-01T00:00:00Z",
      gmailLabelIds: [],
    },
    Classification.parse({
      actionClass: "needs_reply",
      actionType: "reply",
      confidence: overrides.confidence ?? 0.92,
      evidence: overrides.evidence ?? "Please confirm which exam slot you want.",
      dueDate: null,
      senderImportance: "high",
    }),
  );
}

describe("ActionCard", () => {
  it("shows the trust display: why-flagged evidence and confidence text (not color-only)", () => {
    render(<ActionCard email={card()} />);
    expect(screen.getByText(/please confirm which exam slot/i)).toBeInTheDocument();
    expect(screen.getByText(/high confidence/i)).toBeInTheDocument();
  });

  it("marks a borderline item 'not sure' but still renders it in the queue", () => {
    render(<ActionCard email={card({ confidence: 0.6 })} />);
    expect(screen.getByText(/not sure/i)).toBeInTheDocument();
  });

  it("shows the exact confidence percent", () => {
    render(<ActionCard email={card({ confidence: 0.73 })} />);
    expect(screen.getByText(/73%/)).toBeInTheDocument();
  });

  it("a borderline card's tap-to-check opens the email; a confident one has no such button", async () => {
    const onOpen = vi.fn();
    const { rerender } = render(<ActionCard email={card({ confidence: 0.6 })} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole("button", { name: /check this email in gmail/i }));
    expect(onOpen).toHaveBeenCalledWith("x1");

    rerender(<ActionCard email={card({ confidence: 0.95 })} onOpen={onOpen} />);
    expect(screen.queryByRole("button", { name: /check this email in gmail/i })).not.toBeInTheDocument();
  });

  it("fires onDone with the email id", async () => {
    const onDone = vi.fn();
    render(<ActionCard email={card()} onDone={onDone} />);
    await userEvent.click(screen.getByRole("button", { name: /mark done/i }));
    expect(onDone).toHaveBeenCalledWith("x1");
  });

  it("hides action buttons when read-only (everything-else)", () => {
    render(<ActionCard email={card()} readOnly />);
    expect(screen.queryByRole("button", { name: /mark done/i })).not.toBeInTheDocument();
  });
});
