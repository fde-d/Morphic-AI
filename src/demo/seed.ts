import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Classification, toClassifiedEmail, type ClassifiedEmail } from "../spine/types.js";
import type { SpineSnapshot } from "../spine/store.js";

export const DEMO_SPINE_PATH = "data/spine.json";

const DEMO_SYNCED_AT = "2026-07-08T16:00:00.000Z";

export interface DemoSeedOptions {
  cwd?: string;
  out?: string;
  overwrite?: boolean;
}

export interface DemoSeedResult {
  path: string;
  written: boolean;
  count: number;
  refused: boolean;
  message: string;
}

export function demoEmails(): ClassifiedEmail[] {
  return [
    email({
      id: "demo-professor-lab",
      threadId: "demo-professor-lab-thread",
      from: { name: "Prof. Raman Kapoor", email: "rkapoor@example.edu" },
      subject: "Need your lab partner by 5pm today",
      snippet: "Can you reply with your lab partner's name before 5pm today?",
      receivedAt: "2026-07-08T09:05:00.000Z",
      classification: {
        actionClass: "needs_reply",
        actionType: "reply",
        confidence: 0.94,
        evidence: "reply with your lab partner's name before 5pm today",
        dueDate: "2026-07-08",
        senderImportance: "high",
      },
    }),
    email({
      id: "demo-housing-form",
      threadId: "demo-housing-form-thread",
      from: { name: "Housing Office", email: "housing@example.edu" },
      subject: "Sign your housing agreement",
      snippet: "Your housing agreement is ready. Submit it by Friday to keep your room assignment.",
      receivedAt: "2026-07-08T10:20:00.000Z",
      classification: {
        actionClass: "needs_action",
        actionType: "form",
        confidence: 0.9,
        evidence: "Submit it by Friday to keep your room assignment",
        dueDate: "2026-07-10",
        senderImportance: "high",
      },
    }),
    email({
      id: "demo-teammate-review",
      threadId: "demo-teammate-review-thread",
      from: { name: "Maya Chen", email: "maya@example.com" },
      subject: "Can you sanity-check the intro before our call?",
      snippet: "No rush, but if you can glance at the intro before our call that would help.",
      receivedAt: "2026-07-08T11:40:00.000Z",
      classification: {
        actionClass: "needs_reply",
        actionType: "reply",
        confidence: 0.66,
        evidence: "glance at the intro before our call",
        dueDate: null,
        senderImportance: "normal",
      },
    }),
    email({
      id: "demo-career-rsvp",
      threadId: "demo-career-rsvp-thread",
      from: { name: "Career Center", email: "careers@example.edu" },
      subject: "RSVP for Thursday resume workshop",
      snippet: "Spots are limited. Please RSVP by Wednesday if you'd like to attend.",
      receivedAt: "2026-07-08T12:25:00.000Z",
      classification: {
        actionClass: "needs_action",
        actionType: "rsvp",
        confidence: 0.84,
        evidence: "Please RSVP by Wednesday",
        dueDate: "2026-07-15",
        senderImportance: "normal",
      },
    }),
    email({
      id: "demo-ta-quiz",
      threadId: "demo-ta-quiz-thread",
      from: { name: "TA Daniel", email: "daniel@example.edu" },
      subject: "Quiz 3 moved to next Tuesday",
      snippet: "Slides are posted. Nothing you need to do right now.",
      receivedAt: "2026-07-08T13:10:00.000Z",
      classification: {
        actionClass: "fyi",
        actionType: null,
        confidence: 0.88,
        evidence: "Nothing you need to do right now",
        dueDate: null,
        senderImportance: "normal",
      },
    }),
    email({
      id: "demo-github-digest",
      threadId: "demo-github-digest-thread",
      from: { name: "GitHub", email: "noreply@example.com" },
      subject: "Weekly repository digest",
      snippet: "Here's what happened in your repositories this week.",
      receivedAt: "2026-07-08T14:45:00.000Z",
      gmailLabelIds: ["CATEGORY_UPDATES"],
      classification: {
        actionClass: "ignore",
        actionType: null,
        confidence: 0.91,
        evidence: "Weekly repository digest",
        dueDate: null,
        senderImportance: "low",
      },
    }),
  ];
}

export function demoSnapshot(): SpineSnapshot {
  return {
    emails: demoEmails(),
    cursor: "demo-cursor",
    syncedAt: DEMO_SYNCED_AT,
  };
}

export function writeDemoSpine(opts: DemoSeedOptions = {}): DemoSeedResult {
  const cwd = resolve(opts.cwd ?? process.cwd());
  const out = resolve(cwd, opts.out ?? DEMO_SPINE_PATH);
  const overwrite = opts.overwrite ?? false;
  const exists = existsSync(out);

  if (exists && !overwrite) {
    return {
      path: out,
      written: false,
      count: 0,
      refused: true,
      message: `${out} already exists. Re-run with --yes to replace it with demo data.`,
    };
  }

  const snapshot = demoSnapshot();
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");

  return {
    path: out,
    written: true,
    count: snapshot.emails.length,
    refused: false,
    message: `Wrote ${snapshot.emails.length} demo emails to ${out}.`,
  };
}

function email(input: {
  id: string;
  threadId: string;
  from: { name: string; email: string };
  subject: string;
  snippet: string;
  receivedAt: string;
  gmailLabelIds?: string[];
  classification: Classification;
}): ClassifiedEmail {
  return toClassifiedEmail(
    {
      id: input.id,
      threadId: input.threadId,
      from: input.from,
      subject: input.subject,
      snippet: input.snippet,
      receivedAt: input.receivedAt,
      gmailLabelIds: input.gmailLabelIds ?? [],
    },
    Classification.parse(input.classification),
  );
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function main(): void {
  const overwrite = process.argv.includes("--yes");
  const out = argValue("--out");
  const result = writeDemoSpine({ out, overwrite });

  console.log(result.message);
  if (result.written) {
    console.log("Run `npm run server` and `npm run dev`, then open the app to view the seeded queue.");
  }
  process.exit(result.refused ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
