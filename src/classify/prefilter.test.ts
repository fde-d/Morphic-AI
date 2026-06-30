import { describe, it, expect } from "vitest";
import { prefilter } from "./prefilter.js";
import { makeMessage } from "../test-helpers.js";

describe("prefilter", () => {
  it("only ever returns auto_include or needs_llm — never excludes", () => {
    // The whole safety property: no input can be dropped before the LLM.
    const samples = [
      makeMessage({ subject: "hi", body: "just saying hello" }),
      makeMessage({ subject: "50% off", body: "unsubscribe to stop" }),
      makeMessage({ subject: "Re: chat", body: "thanks!" }),
    ];
    for (const m of samples) {
      expect(["auto_include", "needs_llm"]).toContain(prefilter(m));
    }
  });

  it("auto-includes a direct question with a deadline cue", () => {
    const m = makeMessage({
      subject: "Need your partner by today",
      body: "Can you reply with your lab partner's name before 5pm today?",
    });
    expect(prefilter(m)).toBe("auto_include");
  });

  it("auto-includes an IMPORTANT-labeled email that asks a question", () => {
    const m = makeMessage({
      gmailLabelIds: ["IMPORTANT"],
      body: "Could you confirm you received this?",
    });
    expect(prefilter(m)).toBe("auto_include");
  });

  it("sends ambiguous mail to the LLM rather than guessing", () => {
    const m = makeMessage({ subject: "FYI", body: "Sharing the notes from today's meeting." });
    expect(prefilter(m)).toBe("needs_llm");
  });

  it("never auto-includes obvious promo noise (precision-tuned)", () => {
    const m = makeMessage({ subject: "Weekend sale", body: "Shop now. Unsubscribe anytime." });
    expect(prefilter(m)).toBe("needs_llm");
  });
});
