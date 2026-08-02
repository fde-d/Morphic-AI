# TODOS

## viewspec

## classify

### Grow the eval corpus from 10-email seed to 200+
**Priority:** P1
The recall gate is meaningless against the placeholder corpus. Hand-label 200+ real
Gmail emails ("The Assignment" in docs/planning/design.md) and freeze them into
eval/corpus.seed.jsonl. Use `npm run corpus:check` for the current seed gate and
`npm run corpus:ready` to verify the 200+ row / label-coverage target; the ready
command should fail until the real labels are added. `npm run mvp:demo-check`
intentionally skips this so the demo MVP can move; `npm run mvp:validated-check`
keeps it as a real product gate. `npm run demo:seed` gives the demo lane safe
sample data without requiring Composio; `npm run demo:server` serves the
sidecar `data/demo-spine.json` without touching the normal local spine.

## compliance

### Composio production privacy and deletion verification
**Priority:** P1
Before a hosted launch, verify the deployed privacy/deletion URLs and support
channel, then test both Morphic source removal and upstream connected-account
revocation through Composio. The local wipe exists (`npm run data:wipe --
--yes`), and static `/privacy.html` + `/data-deletion.html` pages exist.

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
design FIRST (also gates the interview-corpus moat thesis — see
docs/planning/product.md "10x" / risks).

## auth / security

### Composio tenant isolation and durable session metadata
**Priority:** P2
Use an immutable internal user ID for each Composio user, persist only opaque
account/session references needed for reconnection, and prove one user cannot
resolve another user's connected accounts. Morphic must never persist vendor
OAuth tokens. Effort: M → S. Depends on: first external user decision.

### Team/permissions model design
**Priority:** P3
Codex CEO voice 2026-07-02: CRM/ops use cases want teams, shared permissions,
audit; single-user posture may block adoption exactly when demand appears.
Why: pre-design before first team customer, don't retrofit. Effort: L → M.
Depends on: target-user decision (due at v0 bar).

## Completed

### Validate dueDate format at the classifier trust boundary
**Completed:** 2026-07-08
`Classification.dueDate` now rejects empty/vague/impossible dates at the zod
trust boundary, and `src/viewspec/apply.ts` treats older invalid persisted values
as undated consistently across filtering, grouping, and sorting.

### "overdue" instruction matched but not expressible
**Completed:** 2026-07-08
View specs now support `filter.overdue`; the mock and Claude generators can emit
it, and `applyViewSpec` filters to parseable due dates before `now`.

### `due\b` regex false positives (fondue, residue, undue)
**Completed:** 2026-07-08
The mock generator now matches due/deadline/overdue with leading word boundaries,
so words ending in `due` no longer trigger a deadline view.

### Vendor manifest validation CLI
**Completed:** 2026-07-02 (resolved, not built — reclassified core by DX
cross-model consensus at the autoplan gate; now part of task E-M
(`manifest:check`) in docs/planning/fde-engine.md).
