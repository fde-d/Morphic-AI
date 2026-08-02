# FDE Interview Kit

Status: gate artifact for E8. Use this before writing `src/elicit/` code.

This turns product.md's hard gate into something runnable in an afternoon:
five manual FDE interviews, five rough app sketches, and verbatim reactions.
The output is the first HubSpot/Gmail question tree, not a research report.

## E8 Gate Checklist

E8 may start only when this table is filled with real evidence.
Run `npm run interview:check` to enforce the gate against completed session
files in `docs/planning/interview-sessions/`. The command should fail until
five real sessions are complete.

| # | Person | Tool | Role / workflow | Sketch done? | Verbatim reaction | Keep building? |
|---|---|---|---|---|---|---|
| 1 | Founder | HubSpot sandbox | User #0 CRM/sales workflow | TODO | TODO | TODO |
| 2 | Founder | Gmail | User #0 inbox workflow | TODO | TODO | TODO |
| 3 | External user | TODO | TODO | TODO | TODO | TODO |
| 4 | External user | TODO | TODO | TODO | TODO | TODO |
| 5 | External user | TODO | TODO | TODO | TODO | TODO |

Minimum evidence per row:
- Completed answers to the 10 questions below.
- One hand sketch or text sketch of the app implied by the answers.
- One verbatim reaction after the sketch is shown.
- A yes/no note on whether they would keep using the generated app.

## Interview Script

Open with:

> I am testing Morphic, an AI forward-deployed engineer. Pretend I am the FDE.
> I will ask 10 questions about one workflow inside a tool you already use,
> then I will sketch the custom app I would build over that data. There is no
> right answer; I am looking for how you actually work.

Ask these in order. Do not explain features before the user answers.

1. Which tool and workflow should we customize today?
   Capture the vendor, the object types they touch, and the job they are trying
   to finish.

2. What are the 3-5 records you most need to see first when you open this tool?
   Capture examples, not abstractions.

3. What makes one record urgent, risky, stuck, or worth acting on?
   Listen for taxonomy labels such as overdue task, stalled deal, waiting on
   customer, high-value account, or needs reply.

4. What do you normally ignore, archive, or leave for later?
   This defines the "Everything else" / low-priority escape hatch.

5. What fields do you scan before deciding what to do?
   Capture field names and display slots: title, company/person, status, due
   date, amount, owner, priority, last activity, confidence/evidence.

6. What are the 2-4 actions you repeatedly take from this workflow?
   Keep only safe writes for v1: create task, add note, update stage, archive,
   mark done, snooze.

7. What view would make this feel instantly useful: list, board, calendar, or
   table?
   Ask what it should be grouped or sorted by.

8. What would make you distrust the app's judgment?
   Capture evidence needs, confidence thresholds, audit/review needs, and any
   "do not auto-do this" boundaries.

9. If the app got one thing wrong, how should you correct it?
   Capture the refinement wording they naturally use and whether it should
   persist across rebuilds.

10. If this worked, when would you open it and what would you stop doing
    manually?
    Capture frequency, substitution, and willingness to keep it.

Close by showing the sketch and asking:

> If this app existed on top of your real data, would you use it next week?
> What is the first thing you would change?

Record the answer verbatim.

## Session Capture Template

Create one copy per session under a future `docs/planning/interview-sessions/`
folder, or paste into a private notes file if the answers contain sensitive data.
Do not store secrets, personal contact info, private email bodies, or customer
data in git.

Fast path:

```bash
npm run interview:new -- --tool HubSpot --role "Sales follow-up" --person Founder
npm run interview:new -- --tool Gmail --role "Inbox triage" --person Founder
```

The generated file still fails `npm run interview:check` until every `TODO` is
replaced with real interview evidence.

```md
# FDE Interview Session - YYYY-MM-DD - <tool> - <role>

## Context
- Person:
- Tool:
- Role / workflow:
- Current workaround:

## Answers
1. Tool/workflow:
2. Records to see first:
3. Urgent/risky/stuck signals:
4. Ignore/later signals:
5. Fields scanned:
6. Repeated actions:
7. Preferred view:
8. Trust breakers:
9. Correction/refinement:
10. Usage/substitution:

## App Sketch
- App title:
- Default view:
- Tabs/views:
- Filters:
- Grouping/sorting:
- Actions:
- Evidence/confidence treatment:
- Empty state:

## Verbatim Reaction
>

## Keep Building Signal
- Would use next week: yes/no/unclear
- First requested change:
- Pricing/value clue:
- Follow-up needed:
```

## Question Tree Draft

This is not yet the E8 manifest question tree. It is the skeleton content the
manual sessions should pressure-test.

```json
{
  "treeVersion": "manual-0",
  "steps": [
    { "id": "workflow", "question": "Which tool and workflow should we customize today?", "required": true },
    { "id": "priorityRecords", "question": "What are the 3-5 records you most need to see first?", "required": true },
    { "id": "judgmentSignals", "question": "What makes one record urgent, risky, stuck, or worth acting on?", "required": true },
    { "id": "ignoreSignals", "question": "What do you normally ignore or leave for later?", "required": true },
    { "id": "fields", "question": "What fields do you scan before deciding what to do?", "required": true },
    { "id": "actions", "question": "What actions do you repeatedly take from this workflow?", "required": true },
    { "id": "layout", "question": "What view would make this useful: list, board, calendar, or table?", "required": true },
    { "id": "trust", "question": "What would make you distrust the app's judgment?", "required": true },
    { "id": "refinement", "question": "If the app got one thing wrong, how should you correct it?", "required": true },
    { "id": "usage", "question": "If this worked, when would you open it and what would you stop doing manually?", "required": true }
  ]
}
```

## How To Convert Sessions Into E8 Input

After five sessions:

1. Merge repeated answers into the question tree.
2. Keep answer options only when at least two sessions used the same wording.
3. Turn recurring judgment signals into taxonomy candidates.
4. Turn repeated actions into safe-action candidates.
5. Turn recurring views into app-spec compile rules.
6. Keep surprising one-off requests as follow-up prompts, not skeleton steps.
7. Write the first E8 golden transcript from the strongest session before
   implementing the compiler.
