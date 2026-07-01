import { Classification, toClassifiedEmail } from "../spine/types.js";
import type { ActionClass, ActionType, ClassifiedEmail, EmailMeta, SenderImportance } from "../spine/types.js";

// ============================================================================
// Demo data for the action queue. Built through the real `toClassifiedEmail`
// so confidence bands are derived exactly as production data will be. This
// stands in for the classifier output until real Gmail ingest (T1) lands; the
// UI does not know or care where its ClassifiedEmail[] comes from.
//
// Dates are relative to load time so the due pills ("Today", "Tomorrow",
// "Overdue") always render meaningfully in the running app.
// ============================================================================

const DAY = 86_400_000;
function inDays(n: number): string {
  return new Date(Date.now() + n * DAY).toISOString();
}

interface Seed {
  id: string;
  name: string;
  email: string;
  subject: string;
  snippet: string;
  actionClass: ActionClass;
  actionType: ActionType;
  confidence: number;
  dueInDays: number | null;
  importance: SenderImportance;
  evidence: string;
  receivedDaysAgo: number;
}

const SEEDS: Seed[] = [
  {
    id: "m1",
    name: "Prof. Alan Turing",
    email: "aturing@uni.edu",
    subject: "Re: Your thesis draft — one question before I sign off",
    snippet: "Before I can approve the draft I need you to confirm the dataset you used in section 4…",
    actionClass: "needs_reply",
    actionType: "reply",
    confidence: 0.94,
    dueInDays: 0,
    importance: "high",
    evidence: "I need you to confirm the dataset you used in section 4.",
    receivedDaysAgo: 0,
  },
  {
    id: "m2",
    name: "Registrar's Office",
    email: "registrar@uni.edu",
    subject: "Action required: enrolment confirmation form",
    snippet: "Complete the attached enrolment confirmation to keep your place for the autumn term…",
    actionClass: "needs_action",
    actionType: "form",
    confidence: 0.9,
    dueInDays: 1,
    importance: "high",
    evidence: "Complete the enrolment confirmation form by the deadline.",
    receivedDaysAgo: 1,
  },
  {
    id: "m3",
    name: "Scholarship Fund",
    email: "awards@fund.org",
    subject: "Final call: bursary application closes",
    snippet: "This is the last reminder to submit your bursary application before the window closes…",
    actionClass: "needs_action",
    actionType: "deadline",
    confidence: 0.88,
    dueInDays: -1,
    importance: "normal",
    evidence: "Submit your bursary application before the window closes.",
    receivedDaysAgo: 3,
  },
  {
    id: "m4",
    name: "Sam (Group Project)",
    email: "sam@uni.edu",
    subject: "Can you send me your slides?",
    snippet: "Hey, could you get me your half of the slides so I can merge the deck tonight?",
    actionClass: "needs_reply",
    actionType: "reply",
    confidence: 0.66,
    dueInDays: null,
    importance: "normal",
    evidence: "Could you get me your half of the slides?",
    receivedDaysAgo: 0,
  },
  {
    id: "m5",
    name: "Robotics Society",
    email: "events@robotics.club",
    subject: "RSVP for Friday's build night",
    snippet: "Let us know if you're coming so we can order enough parts and pizza…",
    actionClass: "needs_action",
    actionType: "rsvp",
    confidence: 0.72,
    dueInDays: 4,
    importance: "normal",
    evidence: "Let us know if you're coming to Friday's build night.",
    receivedDaysAgo: 2,
  },
  {
    id: "m6",
    name: "library-noreply",
    email: "noreply@uni.edu",
    subject: "You may have a book due soon",
    snippet: "Our records suggest an item on your account might be approaching its return date…",
    actionClass: "needs_action",
    actionType: "other",
    confidence: 0.44,
    dueInDays: 6,
    importance: "low",
    evidence: "An item might be approaching its return date.",
    receivedDaysAgo: 1,
  },
  {
    id: "m7",
    name: "Course Announcements",
    email: "cs101@uni.edu",
    subject: "Lecture slides posted for week 8",
    snippet: "This week's slides are now available on the course page. No action needed…",
    actionClass: "fyi",
    actionType: null,
    confidence: 0.8,
    dueInDays: null,
    importance: "normal",
    evidence: "This week's slides are now available. No action needed.",
    receivedDaysAgo: 1,
  },
  {
    id: "m8",
    name: "Campus Deals",
    email: "promo@deals.com",
    subject: "50% off textbooks this weekend only",
    snippet: "Unsubscribe anytime. Huge savings on used textbooks across every faculty…",
    actionClass: "ignore",
    actionType: null,
    confidence: 0.85,
    dueInDays: null,
    importance: "low",
    evidence: "Promotional: 50% off, unsubscribe anytime.",
    receivedDaysAgo: 2,
  },
];

function toEmail(seed: Seed): ClassifiedEmail {
  const meta: EmailMeta = {
    id: seed.id,
    threadId: `thread-${seed.id}`,
    from: { name: seed.name, email: seed.email },
    subject: seed.subject,
    snippet: seed.snippet,
    receivedAt: inDays(-seed.receivedDaysAgo),
    gmailLabelIds: ["INBOX"],
  };
  const classification = Classification.parse({
    actionClass: seed.actionClass,
    actionType: seed.actionType,
    confidence: seed.confidence,
    evidence: seed.evidence,
    dueDate: seed.dueInDays === null ? null : inDays(seed.dueInDays),
    senderImportance: seed.importance,
  });
  return toClassifiedEmail(meta, classification);
}

export const demoEmails: ClassifiedEmail[] = SEEDS.map(toEmail);
