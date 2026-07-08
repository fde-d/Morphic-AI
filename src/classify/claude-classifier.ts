import Anthropic from "@anthropic-ai/sdk";
import { Classification } from "../spine/types.js";
import type { RawMessage } from "../ingest/types.js";
import type { Classifier } from "./types.js";
import { prefilter, autoIncludeVerdict } from "./prefilter.js";
import {
  resolveTaxonomy,
  renderSystemPrompt,
  classNames,
  applyRules,
  type ResolvedTaxonomy,
} from "./taxonomy.js";
import { DEFAULT_TAXONOMY } from "./default-taxonomy.js";
import type { VendorManifest } from "../manifest/schema.js";

// Cheap, high-volume model for classification (design decision 5 / cost control).
const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

// E3: the SYSTEM prompt + tool label enum are resolved from the vendor manifest's
// taxonomy (labels/framing), composed with the engine policy scaffold. The tool
// schema is built per-taxonomy so the class enum comes from the manifest, not a
// hardcoded list. actionType/importance stay engine-level enrichment facets.
function buildTool(tax: ResolvedTaxonomy) {
  return {
    name: "record_triage",
    description: "Record the triage verdict for this item.",
    input_schema: {
      type: "object" as const,
      properties: {
        actionClass: { type: "string", enum: classNames(tax) },
        actionType: { type: ["string", "null"], enum: ["reply", "deadline", "form", "rsvp", "other", null] },
        confidence: { type: "number", minimum: 0, maximum: 1, description: "0..1 certainty in the actionClass" },
        evidence: { type: "string", description: "Short quote from the item justifying the call. Max ~200 chars." },
        dueDate: { type: ["string", "null"], description: "ISO date (YYYY-MM-DD) if a deadline is implied, else null" },
        senderImportance: { type: "string", enum: ["high", "normal", "low"] },
      },
      required: ["actionClass", "actionType", "confidence", "evidence", "dueDate", "senderImportance"],
    },
  };
}

export interface ClaudeClassifierOptions {
  apiKey?: string;
  model?: string;
  client?: Anthropic;
  // The taxonomy to classify against. Defaults to Gmail (DEFAULT_TAXONOMY) so
  // zero-arg construction (eval/run.ts, pipeline/deps.ts) is unchanged; pass a
  // manifest to classify a different connector.
  taxonomy?: ResolvedTaxonomy;
  manifest?: VendorManifest;
}

export class ClaudeClassifier implements Classifier {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly taxonomy: ResolvedTaxonomy;
  private readonly canUsePrefilterVerdict: boolean;
  private readonly system: string;
  private readonly tool: ReturnType<typeof buildTool>;

  constructor(opts: ClaudeClassifierOptions = {}) {
    this.model = opts.model ?? DEFAULT_MODEL;
    this.client =
      opts.client ??
      new Anthropic({ apiKey: opts.apiKey ?? process.env.ANTHROPIC_API_KEY });
    this.taxonomy =
      opts.taxonomy ??
      (opts.manifest ? resolveTaxonomy(opts.manifest) : DEFAULT_TAXONOMY);
    this.canUsePrefilterVerdict = supportsAutoIncludeVerdict(this.taxonomy);
    // Composed once per classifier — the prompt is taxonomy-derived, not per-message.
    this.system = renderSystemPrompt(this.taxonomy);
    this.tool = buildTool(this.taxonomy);
  }

  async classify(msg: RawMessage): Promise<Classification> {
    // Cost control: obvious Gmail action emails skip the LLM entirely. The
    // pre-filter never excludes, so this only short-circuits confident YES cases
    // when the taxonomy can accept the Gmail-shaped auto verdict.
    if (this.canUsePrefilterVerdict && prefilter(msg) === "auto_include") {
      return autoIncludeVerdict(msg);
    }

    // Rules-before-LLM (E3): a deterministic label from the item's fields with no
    // model call. Gmail ships zero rules → always null → unchanged LLM path.
    const ruled = applyRules(this.taxonomy.rules, msg.meta);
    if (ruled) return ruled;

    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: 512,
      system: this.system,
      tools: [this.tool],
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

function supportsAutoIncludeVerdict(tax: ResolvedTaxonomy): boolean {
  return classNames(tax).includes("needs_action");
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
