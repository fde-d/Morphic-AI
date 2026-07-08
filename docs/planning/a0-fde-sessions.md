# A0 Manual FDE Sessions

Status: POST-MVP VALIDATION. A0 is not required for the MVP loop. It is complete
only after five sessions are logged, sketches are attached, and the first
non-founder demand datapoint is recorded.

Owner: Manav. No code. No production data copied into this doc. Keep all raw
answers in the capture sheet or a private note, then summarize only the fields
below.

## Why This Exists

A0 validates and tunes E8 after the seeded MVP loop exists. The point is to
replace founder assumptions with real tool work once there is something to show.
The sessions must answer three questions:

1. Can the same 10-question skeleton produce useful apps for HubSpot and Gmail?
2. What app-spec choices does each answer imply: views, filters, grouping,
   actions, card slots, and judgment labels?
3. Does one non-founder tool-user react with real pull, indifference, or
   rejection?

The output post-MVP needs is a revised question-tree v1 plus five answer sets
that can become golden transcripts later.

## Session Mix

Run five sessions with at least two humans:

| Session | Participant | Tool | Goal |
|---|---|---|---|
| A0-S1 | Manav | HubSpot sandbox | CRM app over deals, tasks, tickets, contacts, companies. |
| A0-S2 | Manav | Gmail | Second-connector proof over inbox triage and safe actions. |
| A0-S3 | One other tool-user | Their primary business tool | First non-founder demand signal. |
| A0-S4 | Same tool-user | Second workflow in that tool, or another daily tool | Check if the tree holds beyond one workflow. |
| A0-S5 | Same tool-user | Exception/reporting/follow-up workflow | Stress-test edge cases and willingness to keep the app. |

The other participant should live in a business tool at least five days a week:
sales, support, operations, recruiting, project management, finance, or admin.
If they only have one tool, run three sessions against three workflows inside
that tool: daily triage, follow-up/reporting, and exception handling.

## Run Protocol

Before the session:

1. Pick the tool and workflow.
2. Open the account or sandbox. Do not copy secrets, tokens, or private customer
   data into the notes.
3. Start a blank answer capture using the template below.
4. Timebox the interview to 10-15 minutes and the sketch to 10 minutes.

Opening line:

> I am going to ask 10 questions like a forward-deployed engineer would. The
> goal is not to judge the current tool. The goal is to understand what app you
> wish existed on top of it. You can skip anything.

During the session:

- Ask the questions in order.
- Ask "show me where that happens" when the answer is vague.
- Capture the user's words verbatim before interpreting them.
- Mark every skip explicitly.
- Do not pitch Morphic until after the reaction is captured.

After the 10 questions:

1. Sketch the implied app in plain text or by hand.
2. Show the sketch to the participant.
3. Capture the reaction verbatim.
4. Record whether they asked to keep it, use it, pay for it, share it, or change
   it.

## The 10-Question Script

Use the same core question every time. The vendor probes only clarify the local
tool.

| ID | Core question | HubSpot probes | Gmail probes |
|---|---|---|---|
| Q1 | What job should this app do for you every workday? | Which sales, support, or ops job should HubSpot stop making painful? | Which inbox job should Gmail stop making painful? |
| Q2 | What objects do you actually act on? | Deals, tasks, tickets, contacts, companies, notes, calls, meetings, custom properties. | Threads, senders, labels, domains, attachments, dates, unread/starred state. |
| Q3 | What are the top three situations that deserve attention before everything else? | Stalled deals, overdue tasks, silent customers, risky tickets, high-value accounts. | Needs reply, needs action, waiting on me, important FYI, can ignore. |
| Q4 | What statuses, stages, or time thresholds mean stuck, done, waiting, or ignore? | Pipeline stage, owner, close date, last activity, task due date, ticket status. | Labels, age, last sender, thread state, snooze date, previous replies. |
| Q5 | What do you need to see in the first five seconds to decide what to do? | Account, owner, amount, stage, age, last touch, next task, evidence. | Sender, subject, ask, deadline, last message, evidence, confidence. |
| Q6 | What actions should be available from the app? | Create task, add note, update deal stage. Name any action that must require confirmation. | Done, archive, snooze. Name any action that must require confirmation. |
| Q7 | How do you naturally slice or scan this work? | By stage, owner, amount, close date, account tier, overdue status. | By sender, urgency, action class, due date, thread age, label. |
| Q8 | What does the native tool fail to show or make obvious? | Anything HubSpot's view editor cannot build in 10 minutes. | Anything Gmail search, labels, or filters do not make obvious. |
| Q9 | What should the app never hide or guess silently? | Missing scopes, hidden objects, custom fields, low-confidence judgments, destructive writes. | Filtered-out threads, low confidence, archived items, stale sync, write failures. |
| Q10 | If this app existed tomorrow, what would you keep, revise, pay for, or share? | Capture exact reaction after the HubSpot sketch. | Capture exact reaction after the Gmail sketch. |

## Answer Capture Template

Create one copy per session.

```yaml
session:
  id: A0-S__
  date:
  facilitator:
  participant_code:
  participant_type: founder | non_founder
  role:
  tool_vendor:
  workflow:
  account_type: sandbox | real | mock
  duration_minutes:
  completed_questions:
  skipped_questions:
  consent_to_record_verbatim: yes | no
  redaction_rule:

answers:
  - question_id: Q1
    exact_question:
    answer_verbatim:
    observed_objects_or_screens:
    interpreted_answer_fields:
    follow_up_asked:
    skipped: false
    confidence: high | medium | low
    app_spec_implications:
    open_questions:
```

Do not clean up the first answer too early. Put the raw quote first, then the
interpretation.

## Question-Tree V1

This is the E8-facing skeleton. IDs are stable. Answer fields are snake_case so
they can map into a future manifest question tree and golden transcripts.

| Step | Required | Answer fields | Expected app-spec implication | HubSpot difference | Gmail difference |
|---|---|---|---|---|---|
| Q1 `job_to_be_done` | Yes | `role`, `workflow_name`, `daily_job`, `success_moment`, `app_title_words` | `title`, `defaultView`, vendor framing, first spec-sheet section. | Usually account/pipeline/workflow language. | Usually queue/inbox/outcome language. |
| Q2 `objects_in_scope` | Yes | `primary_object_types`, `secondary_object_types`, `relationships`, `source_of_truth` | View `objectType` scope, ItemCard slots, possible joins via `sourceRef`. | Deals/tasks/tickets/contacts/companies; associations matter. | Threads/messages/senders/labels; conversation state matters. |
| Q3 `attention_signals` | Yes | `attention_labels`, `priority_order`, `evidence_needed`, `confidence_threshold` | Taxonomy labels, hero view filter, evidence line, confidence display. | Often rule-first: stage age, amount, close date, last activity. | Often classifier-first: ask, urgency, obligation, sender importance. |
| Q4 `state_mapping` | Yes | `status_fields`, `stuck_rules`, `done_rules`, `waiting_rules`, `ignore_rules`, `age_thresholds` | Filters, group order, default exclusion rules, empty states. | Pipeline and task status map to app states. | Labels/thread age/last sender map to app states. |
| Q5 `decision_card` | Yes | `must_show_fields`, `nice_to_have_fields`, `evidence_format`, `sort_signal` | ItemCard slot contract, default sort, visible evidence. | Amount, owner, stage, account, next task. | Sender, subject, deadline, last message, ask summary. |
| Q6 `safe_actions` | Yes | `desired_actions`, `action_params`, `confirmation_required`, `forbidden_actions` | `actions[]`, action button labels, confirmation tier, audit needs. | Create task/add note/update deal stage. | Done/archive/snooze. |
| Q7 `view_model` | Yes | `views_requested`, `layout_preference`, `group_by`, `sort_by`, `filters`, `default_view` | `views[]`, `layout`, `groupBy`, `sort`, tab order. | Board by stage/owner or list by overdue/high-value. | List/calendar/board by due date/action class/sender. |
| Q8 `native_gap` | Yes | `native_gap`, `current_workaround`, `not_buildable_in_native_tool`, `why_now` | Differentiation note, app reveal copy, v0-bar evidence. | Must beat HubSpot's native view editor. | Must beat Gmail labels/search/snooze alone. |
| Q9 `rescue_edges` | Yes | `never_hide`, `scope_limits`, `low_confidence_behavior`, `stale_data_behavior`, `empty_state_copy` | Partial view handling, scope CTA, confidence display, fallback rules. | Missing scopes/custom fields are common. | Stale sync, archived mail, false positives are common. |
| Q10 `demand_reaction` | Yes | `reaction_verbatim`, `keep_request`, `revise_request`, `share_request`, `pay_signal`, `urgency`, `objections` | First-demand datapoint, post-generation edit-rate seed, E9 refinement backlog. | Demand may be tied to revenue or pipeline accuracy. | Demand may be tied to time saved and trust. |

### Compile Notes For E8

Treat every step as deterministic first. The skeleton must compile without an
LLM. Agent follow-ups can add depth, but degraded mode cannot dead-end.

Minimal deterministic mapping:

```yaml
app_spec_seed:
  title: Q1.app_title_words || "{vendor} workbench"
  default_view: Q7.default_view || "attention"
  views:
    - id: "attention"
      source_questions: [Q2, Q3, Q4, Q5, Q7]
      layout: Q7.layout_preference || "list"
      object_types: Q2.primary_object_types
      filters: Q3.attention_labels + Q4.stuck_rules + Q7.filters
      group_by: Q7.group_by
      sort_by: Q5.sort_signal || Q7.sort_by
    - id: "everything_else"
      source_questions: [Q2, Q9]
      layout: "list"
      object_types: Q2.primary_object_types
      filters: "not in attention filter"
  actions: Q6.desired_actions minus Q6.forbidden_actions
  card_slots: Q5.must_show_fields
  evidence:
    labels: Q3.attention_labels
    format: Q5.evidence_format
    low_confidence_behavior: Q9.low_confidence_behavior
```

Validation rule for the future tree: each required question must have at least
one answer field that maps to `views`, `actions`, `card_slots`, `evidence`, or
`rescue_edges`. If it does not affect the app, cut it.

## App Sketch Template

Create one sketch per session. Text is enough.

```yaml
sketch:
  session_id:
  app_title:
  vendor:
  one_sentence_job:
  native_gap_this_solves:
  default_view:
  views:
    - id:
      name:
      layout: list | board | table | calendar
      object_types:
      filters:
      group_by:
      sort_by:
      item_card_slots:
      evidence_line:
      confidence_display:
      actions:
      empty_state:
      partial_scope_behavior:
  everything_else_escape_hatch:
  safe_actions_requiring_confirmation:
  sketch_artifact: photo_path | text_only | link
  user_requested_revisions:
```

The sketch should be specific enough that an engineer can tell whether E8
compiled the same app from the transcript.

## Reaction Logging Template

Capture the reaction before explaining the product vision.

```yaml
reaction:
  session_id:
  shown_artifact:
  timestamp:
  quote_verbatim:
  body_language_or_pause:
  demand_signal: 0_no_interest | 1_polite | 2_wants_iteration | 3_asks_to_use
  asked_to_keep_app: yes | no
  asked_when_can_i_have_this: yes | no
  asked_to_share_with_someone: yes | no
  pricing_or_budget_mention:
  main_objection:
  requested_change:
  follow_up_committed:
  observer_interpretation:
```

Demand-signal rubric:

| Score | Meaning | Examples |
|---|---|---|
| 0 | No pull | "Interesting" then no concrete use or next step. |
| 1 | Polite pull | Says it is useful but does not ask to keep, try, or share it. |
| 2 | Iteration pull | Asks for changes, a second sketch, or wants to see it on real data. |
| 3 | Real pull | Asks when they can use it, keep it, pay for it, or share it with a teammate. |

## First-Demand Datapoint

Create this row from the first non-founder session that scores 2 or 3. If all
non-founder sessions score 0 or 1, record the strongest non-demand datapoint
instead and do not mark A0 as validated demand.

```yaml
first_demand_datapoint:
  status: pending | captured | no_demand_found
  session_id:
  participant_code:
  participant_role:
  participant_tool:
  workflow:
  painful_current_workaround:
  app_sketch_summary:
  exact_reaction_quote:
  demand_signal_score:
  asked_to_keep_or_use:
  urgency:
  willingness_to_pay_or_budget:
  requested_revisions:
  strongest_objection:
  next_step:
  why_this_counts_or_does_not_count:
```

## Done Criteria

A0 is done only when all of these are true:

- Five session capture sheets exist.
- At least two founder dogfood sessions exist: HubSpot sandbox and Gmail.
- At least three sessions involve one non-founder tool-user or their real
  workflows.
- Every session has answers for Q1-Q10 or explicit skips.
- Every session has an app sketch.
- Every session has verbatim reaction logging.
- The first-demand datapoint is captured, or the absence of demand is recorded
  honestly.
- Question-tree v1 has been revised once after the sessions, with changes
  logged.
- No source code changed for A0.

## Revision Log

| Date | Change |
|---|---|
| 2026-07-08 | Initial A0 operating doc and E8-facing question-tree v1. |
