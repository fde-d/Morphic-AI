# TODOS

## viewspec

### Validate dueDate format at the classifier trust boundary
**Priority:** P2
`src/spine/types.ts` accepts any string for `dueDate` (`z.string().nullable()`), so the
classifier can emit "" / "TBD" / "unknown". The three consumers in
`src/viewspec/apply.ts` disagree about what "has a due date" means (filter: `!== null`,
grouping: truthiness, sorting: parseability), so a "deadline calendar" can render a
"No date" group or garbage-keyed buckets. Enforce ISO shape at the boundary or
centralize one `hasParseableDueDate` predicate. Found by adversarial review on
fix/viewspec-deadline-filter.

### "overdue" instruction matched but not expressible
**Priority:** P3
The MockGenerator trigger regex matches "overdue", but the view-spec schema has no
past-due filter (`dueWithinDays` is min 0 and negative `daysUntil` is excluded in
apply.ts), so "show overdue" returns all dated mail including future items. Either add a
past-due filter axis to the schema or drop "overdue" from the trigger.

### `due\b` regex false positives (fondue, residue, undue)
**Priority:** P4
`/deadlines?|due\b|overdue/` in mock-generator.ts matches any word ending in "due". Since
the deadline branch now sets `hasDueDate: true`, a false positive hides undated mail.
Consider leading word boundaries (`\bdue\b`, `\boverdue\b`).

## classify

### Grow the eval corpus from 10-email seed to 200+
**Priority:** P1
The recall gate is meaningless against the placeholder corpus. Hand-label 200+ real
Gmail emails ("The Assignment" in docs/planning/design.md) and freeze them into
eval/corpus.seed.jsonl.

## compliance

### T10 — Google OAuth verification + CASA (write scope)
**Priority:** P1
External Google process; gates public launch, not the build. Start early — see
docs/planning/design.md T10.

## engine (deferred from autoplan review 2026-07-02 — Morphic AI-FDE pivot)

### Multi-app per user
**Priority:** P2
Several generated apps side by side with an app registry. Why: one interview per
workflow, users have more than one workflow. Effort: M → S with CC. Depends on:
E8 shipped, app-spec `specVersion` stable. Minimal two-app switcher IS in v1
scope (design fold); this item is the full registry.

### Template gallery (role-based app-spec presets)
**Priority:** P3
Pre-built app-specs per role as interview shortcuts. Why: onboarding accelerant.
Effort: M → S. Depends on: interview eval (E10) proving the compile path.

## elicit

### Cross-vendor interview memory / user profile
**Priority:** P2
Reuse "you said you're a sales manager" across vendors. Why: second interview
should be shorter than the first. Effort: M → S. Depends on: privacy/data-retention
design FIRST (also gates the interview-corpus moat thesis in
~/.gstack/projects/fde-d-MVP/ceo-plans/2026-07-02-morphic-ai-fde.md).

## auth / security

### Multi-user token encryption at rest
**Priority:** P2
Gmail/HubSpot OAuth tokens use the single-user local pattern
(`src/ingest/gmail/auth.ts`). Why: required before any second real user.
Effort: M → S. Depends on: first external user decision.

### Team/permissions model design
**Priority:** P3
Codex CEO voice 2026-07-02: CRM/ops use cases want teams, shared permissions,
audit; single-user posture may block adoption exactly when demand appears.
Why: pre-design before first team customer, don't retrofit. Effort: L → M.
Depends on: target-user decision (due at v0 bar).

## Completed

### Vendor manifest validation CLI
**Completed:** 2026-07-02 (resolved, not built — reclassified core by DX
cross-model consensus at the autoplan gate; now part of task E-M
(`manifest:check`) in docs/planning/fde-engine.md).
