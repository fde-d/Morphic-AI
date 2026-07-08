import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { RawMessage } from "../ingest/types.js";
import { makeEmailMeta } from "../spine/types.js";
import { ClaudeClassifier } from "./claude-classifier.js";
import { DEFAULT_TAXONOMY } from "./default-taxonomy.js";
import type { ResolvedTaxonomy } from "./taxonomy.js";

function rawActionEmail(): RawMessage {
  return {
    meta: makeEmailMeta({
      id: "m1",
      threadId: "t1",
      from: { name: "Ops", email: "ops@example.com" },
      subject: "Can you confirm this by tomorrow?",
      snippet: "Please confirm the rollout by tomorrow.",
      receivedAt: "2026-07-08T10:00:00.000Z",
      gmailLabelIds: [],
    }),
    body: "Can you confirm the rollout by tomorrow?",
    threadContext: [],
  };
}

function clientReturning(actionClass: string): Anthropic {
  return {
    messages: {
      create: vi.fn(async () => ({
        content: [
          {
            type: "tool_use",
            id: "toolu_test",
            name: "record_triage",
            input: {
              actionClass,
              actionType: null,
              confidence: 0.8,
              evidence: "test evidence",
              dueDate: null,
              senderImportance: "normal",
            },
          },
        ],
      })),
    },
  } as unknown as Anthropic;
}

describe("ClaudeClassifier prefilter contract", () => {
  it("keeps the Gmail auto-include fast path when the taxonomy supports the verdict label", async () => {
    const client = clientReturning("needs_action");
    const classifier = new ClaudeClassifier({ taxonomy: DEFAULT_TAXONOMY, client });

    const result = await classifier.classify(rawActionEmail());

    expect(result.actionClass).toBe("needs_action");
    expect(client.messages.create).not.toHaveBeenCalled();
  });

  it("does not emit Gmail labels for a HubSpot-shaped taxonomy", async () => {
    const hubspotTaxonomy: ResolvedTaxonomy = {
      framing: "Triage HubSpot CRM records.",
      labels: [
        { name: "stalled_deal", description: "stalled deal" },
        { name: "overdue_task", description: "overdue task" },
        { name: "unanswered_ticket", description: "unanswered ticket" },
        { name: "fyi", description: "informational" },
      ],
      rules: [],
    };
    const client = clientReturning("fyi");
    const classifier = new ClaudeClassifier({ taxonomy: hubspotTaxonomy, client });

    const result = await classifier.classify(rawActionEmail());

    expect(result.actionClass).toBe("fyi");
    expect(client.messages.create).toHaveBeenCalledTimes(1);
  });
});
