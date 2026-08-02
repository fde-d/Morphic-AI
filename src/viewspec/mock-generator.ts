import { DEFAULT_VIEW_SPEC, ViewSpec } from "./types.js";
import type { ViewSpecGenerator } from "./generator.js";

// Deterministic, keyless view-spec generator. Three jobs:
//   1. Reshape the inbox instantly client-side, with no LLM round trip, for the
//      common instructions ("as a calendar", "group by sender", "show forms").
//   2. Let tests + the eval path exercise apply() end to end with no API key.
//   3. Be the offline fallback the ClaudeGenerator degrades to.
// Intentionally simple layered keyword matching — it does NOT try to understand
// arbitrary phrasing; that is the real ClaudeGenerator's job. Returns null when
// nothing matches so the caller can keep the current view (design decision 4).
export class MockGenerator implements ViewSpecGenerator {
  // eslint-disable-next-line @typescript-eslint/require-await
  async generate(instruction: string): Promise<ViewSpec | null> {
    const t = instruction.toLowerCase();
    const spec: ViewSpec = structuredClonePlain(DEFAULT_VIEW_SPEC);
    let matched = false;

    // --- Layout ---
    if (/\bcalendar\b|\bschedule\b|by day|by date/.test(t)) {
      spec.layout = "calendar";
      spec.groupBy = "dueDate";
      spec.sort = { field: "dueDate", direction: "asc" };
      matched = true;
    } else if (/\bboard\b|\bkanban\b|columns?\b/.test(t)) {
      spec.layout = "board";
      spec.groupBy = "actionClass";
      matched = true;
    } else if (/\btable\b|\bspreadsheet\b|\bgrid\b/.test(t)) {
      spec.layout = "table";
      matched = true;
    } else if (/\blist\b/.test(t)) {
      spec.layout = "list";
      matched = true;
    }

    // --- Filter: scope ---
    // "overdue" is a past-due filter, not just "has a due date".
    if (/\boverdue\b|\bpast due\b/.test(t)) {
      spec.filter = { ...spec.filter, hasDueDate: true, overdue: true };
      spec.sort = { field: "dueDate", direction: "asc" };
      matched = true;
    }
    // "deadline"/"due" in user speech means "has a due date", not the
    // classifier's actionType=deadline — a form due Friday IS a deadline to the
    // user. Filtering on actionType made the advertised "deadline calendar"
    // instruction render an empty view over a queue full of dated emails.
    if (/\bdeadlines?\b|\bdue\b/.test(t)) {
      spec.filter = { ...spec.filter, hasDueDate: true };
      spec.sort = { field: "dueDate", direction: "asc" };
      matched = true;
    }
    if (/\bforms?\b/.test(t)) {
      spec.filter = { ...spec.filter, actionTypes: ["form"] };
      matched = true;
    }
    if (/rsvps?|invit/.test(t)) {
      spec.filter = { ...spec.filter, actionTypes: ["rsvp"] };
      matched = true;
    }
    if (/needs? repl|to repl|waiting on me|owe a repl/.test(t)) {
      spec.filter = { ...spec.filter, classes: ["needs_reply"] };
      matched = true;
    }
    if (/important|urgent|high priority|from my (boss|professor|prof)/.test(t)) {
      spec.filter = { ...spec.filter, importance: ["high"] };
      matched = true;
    }
    if (/not sure|uncertain|low confidence|borderline/.test(t)) {
      spec.filter = { ...spec.filter, bands: ["low"] };
      matched = true;
    }
    if (/this week|next 7|coming week/.test(t)) {
      spec.filter = { ...spec.filter, dueWithinDays: 7 };
      matched = true;
    }
    if (/today|by end of day|due now/.test(t)) {
      spec.filter = { ...spec.filter, dueWithinDays: 0 };
      matched = true;
    }
    // "everything" / "all my mail" widens past the default queue-only filter.
    if (/everything|all (my )?(mail|email)|whole inbox/.test(t)) {
      spec.filter = { ...spec.filter, classes: undefined };
      matched = true;
    }

    // --- Grouping (explicit, overrides layout default) ---
    if (/group by sender|by sender|per sender/.test(t)) {
      spec.groupBy = "senderImportance";
      matched = true;
    } else if (/group by (type|action)|by action type/.test(t)) {
      spec.groupBy = "actionType";
      matched = true;
    } else if (/group by (day|date|deadline)/.test(t)) {
      spec.groupBy = "dueDate";
      matched = true;
    }

    // --- Sort ---
    if (/newest|most recent|latest/.test(t)) {
      spec.sort = { field: "receivedAt", direction: "desc" };
      matched = true;
    } else if (/oldest/.test(t)) {
      spec.sort = { field: "receivedAt", direction: "asc" };
      matched = true;
    } else if (/most confident|highest confidence/.test(t)) {
      spec.sort = { field: "confidence", direction: "desc" };
      matched = true;
    }

    if (!matched) return null;

    spec.title = titleFor(instruction);
    // Re-validate: even our own construction goes through the trust boundary so
    // a bad edit here fails loudly in tests rather than shipping a broken view.
    return ViewSpec.parse(spec);
  }
}

// A tidy title from the raw instruction: trim, cap length, sentence-case.
function titleFor(instruction: string): string {
  const s = instruction.trim().replace(/\s+/g, " ").slice(0, 80);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Small structured clone that avoids depending on the global structuredClone
// (kept simple since ViewSpec is plain JSON — no dates, no maps).
function structuredClonePlain<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
