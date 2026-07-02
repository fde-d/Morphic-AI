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

## Completed
