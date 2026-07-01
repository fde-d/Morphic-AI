import Anthropic from "@anthropic-ai/sdk";
import { Classification } from "../spine/types.js";
import type { RawMessage } from "../ingest/types.js";
import type { Classifier } from "./types.js";
import { prefilter } from "./prefilter.js";

// Cheap, high-volume model for classification (design decision 5 / cost control).
const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

const SYSTEM = `You triage a single email for ONE user's inbox. Decide whether the
USER must personally act, and why. Recall matters more than precision: when unsure
whether the user owes a reply or action, lean toward needs_reply/needs_action with
lower confidence rather than fyi/ignore — a missed action email is the worst outcome.

Classes:
- needs_reply: someone is waiting on the user's written response.
- needs_action: the user must DO something (submit a form, meet a deadline, RSVP, complete a task) — not necessarily a reply.
- fyi: relevant but no action required.
- ignore: newsletters, promotions, automated noise.

Judge at the THREAD level: if the user already replied and nothing new is asked, it is likely fyi/ignore.
Always quote a short piece of the email as evidence for your call.`;

// Tool schema = the structured output contract. Forcing this tool guarantees a
// parseable object instead of free text.
const TOOL = {
  name: "record_triage",
  description: "Record the triage verdict for this email.",
  input_schema: {
    type: "object" as const,
    properties: {
      actionClass: { type: "string", enum: ["needs_reply", "needs_action", "fyi", "ignore"] },
      actionType: { type: ["string", "null"], enum: ["reply", "deadline", "form", "rsvp", "other", null] },
      confidence: { type: "number", minimum: 0, maximum: 1, description: "0..1 certainty in the actionClass" },
      evidence: { type: "string", description: "Short quote from the email justifying the call. Max ~200 chars." },
      dueDate: { type: ["string", "null"], description: "ISO date (YYYY-MM-DD) if a deadline is implied, else null" },
      senderImportance: { type: "string", enum: ["high", "normal", "low"] },
    },
    required: ["actionClass", "actionType", "confidence", "evidence", "dueDate", "senderImportance"],
  },
};

export interface ClaudeClassifierOptions {
  apiKey?: string;
  model?: string;
  client?: Anthropic;
}

export class ClaudeClassifier implements Classifier {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(opts: ClaudeClassifierOptions = {}) {
    this.model = opts.model ?? DEFAULT_MODEL;
    this.client =
      opts.client ??
      new Anthropic({ apiKey: opts.apiKey ?? process.env.ANTHROPIC_API_KEY });
  }

  async classify(msg: RawMessage): Promise<Classification> {
    // Cost control: obvious action emails skip the LLM entirely. The pre-filter
    // never excludes, so this only short-circuits confident YES cases.
    if (prefilter(msg) === "auto_include") {
      return Classification.parse({
        actionClass: "needs_action",
        actionType: "other",
        confidence: 0.9,
        evidence: msg.meta.subject.slice(0, 200),
        dueDate: null,
        senderImportance: "high",
      });
    }

    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: 512,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: "tool", name: "record_triage" },
      messages: [{ role: "user", content: renderPrompt(msg) }],
    });

    const toolUse = res.content.find((b) => b.type === "tool_use");
    if (!toolUse || toolUse.type !== "tool_use") {
      throw new Error("Classifier returned no tool_use block");
    }
    // zod is the runtime gate: a malformed model output throws here instead of
    // poisoning the spine.
    return Classification.parse(toolUse.input);
  }
}

function renderPrompt(msg: RawMessage): string {
  const thread =
    msg.threadContext.length > 0
      ? `\n\nEARLIER IN THREAD (oldest first):\n` +
        msg.threadContext.map((m) => `[${m.from}] ${truncate(m.body, 600)}`).join("\n---\n")
      : "";
  return [
    `From: ${msg.meta.from.name} <${msg.meta.from.email}>`,
    `Subject: ${msg.meta.subject}`,
    `Gmail labels: ${msg.meta.gmailLabelIds.join(", ") || "(none)"}`,
    ``,
    truncate(msg.body, 4000),
    thread,
  ].join("\n");
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
