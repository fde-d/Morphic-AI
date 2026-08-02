import { describe, expect, it } from "vitest";
import { assessSession, assessSessions, type SessionFile } from "./interview-gate.js";

const COMPLETE = `# FDE Interview Session - 2026-07-08 - HubSpot - Sales

## Context
- Person: Founder
- Tool: HubSpot
- Role / workflow: Sales follow-up
- Current workaround: Manual saved views and notes

## Answers
1. Tool/workflow: HubSpot sales pipeline follow-up
2. Records to see first: overdue tasks, stale deals, open tickets
3. Urgent/risky/stuck signals: past close date and no recent activity
4. Ignore/later signals: closed deals and future tasks
5. Fields scanned: deal name, company, amount, stage, close date
6. Repeated actions: create task, add note, update stage
7. Preferred view: board by stage with overdue list
8. Trust breakers: no evidence or hidden writes
9. Correction/refinement: "only show enterprise deals"
10. Usage/substitution: open each morning instead of checking three saved views

## App Sketch
- App title: Sales follow-up console
- Default view: Overdue and stalled
- Tabs/views: Tasks, deals, tickets
- Filters: open records only
- Grouping/sorting: group by stage, sort by close date
- Actions: create task, add note, update stage
- Evidence/confidence treatment: show rule evidence and confidence
- Empty state: "No overdue work"

## Verbatim Reaction
> I would use this next week if it showed why each deal was marked stalled.

## Keep Building Signal
- Would use next week: yes
- First requested change: add owner filter
- Pricing/value clue: saves daily review time
- Follow-up needed: send sketch
`;

const PLACEHOLDER = `# FDE Interview Session - TODO

## Context
- Person: TODO
- Tool: TODO
- Role / workflow: TODO
- Current workaround: TODO

## Answers
1. Tool/workflow: TODO
2. Records to see first: TODO
3. Urgent/risky/stuck signals: TODO
4. Ignore/later signals: TODO
5. Fields scanned: TODO
6. Repeated actions: TODO
7. Preferred view: TODO
8. Trust breakers: TODO
9. Correction/refinement: TODO
10. Usage/substitution: TODO

## App Sketch
- App title: TODO
- Default view: TODO
- Tabs/views: TODO
- Filters: TODO
- Grouping/sorting: TODO
- Actions: TODO
- Evidence/confidence treatment: TODO

## Verbatim Reaction
> TODO

## Keep Building Signal
- Would use next week: TODO
- First requested change: TODO
`;

describe("interview gate", () => {
  it("accepts a complete session capture", () => {
    const result = assessSession({ name: "hubspot.md", text: COMPLETE });
    expect(result.complete).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("rejects placeholders and missing required fields", () => {
    const result = assessSession({ name: "todo.md", text: PLACEHOLDER });
    expect(result.complete).toBe(false);
    expect(result.issues).toContain("Person is missing or still placeholder");
    expect(result.issues).toContain("answer 1 is missing or still placeholder");
    expect(result.issues).toContain("Empty state is missing or still placeholder");
  });

  it("requires five complete sessions for the gate", () => {
    const files: SessionFile[] = Array.from({ length: 5 }, (_, i) => ({
      name: `s${i + 1}.md`,
      text: COMPLETE,
    }));
    expect(assessSessions(files).complete).toBe(true);
    expect(assessSessions(files.slice(0, 4)).complete).toBe(false);
  });
});
