# E3 (enrich): taxonomy-as-config — build plan

Status: eng-reviewed 2026-07-04 (/plan-eng-review). Source epic: `fde-engine.md` E3.
Hard constraint: **Gmail eval recall gate (0.95) stays green.**

## Goal

Move the classifier's labels + prompt out of hardcoded TypeScript and into the
vendor manifest's `TaxonomyDef`. Gmail becomes taxonomy config #1. The engine
keeps the vendor-agnostic policy; the manifest supplies the vendor-specific
label set and domain framing.

## What already exists (reuse, do not rebuild)

- **Manifest `TaxonomyDef` contract** (E-M) — `labels`, `rules` (`EnrichRule` +
  6 `RuleOp`s), `promptTemplate` — `src/manifest/schema.ts:117-155`.
- **Gmail taxonomy data** already populated — `src/manifest/examples/gmail.manifest.json:38-48`.
- **Integrity checks** already validate rules — M200 (field exists), M201 (label
  declared), M111 (op/value) — `src/manifest/integrity.ts:94-127`.
- **E5 precedent** — `validateManifest(gmailManifestJson)` singleton →
  `fieldCatalogFromManifest()` resolver → startup drift guard. E3 mirrors the
  resolver, but uses a **lighter** guard (see Decision 5).
- **Prefilter** (include-only) + **`ResilientClassifier`** (degraded mode) are
  engine-level and untouched.
- **`metrics.ts` already computes precision + falsePositive** (`src/eval/metrics.ts:24`)
  — the precision floor (Decision 6) is a baseline compare, no new math.

## Locked decisions (from review)

1. **Framing-only template.** `promptTemplate` = the vendor's domain-framing
   block. Engine composes `SYSTEM = scaffold(recall-bias, thread-level judgment,
   evidence quoting, output contract) + injected {label: description} list +
   framing block`. `renderPrompt` keeps building the per-message USER content
   (subject/from/labels/body/thread) unchanged. Gmail's `promptTemplate` is
   trimmed to the framing sentence; its `{{placeholders}}` dropped (the engine
   USER block owns fields). Tool enum built from manifest label names.

2. **Rules flow: `prefilter → rules → LLM`.** `applyRules(rules, item)` returns
   `Classification | null` on first match (documented array-order precedence),
   else `null` → fall through to the LLM. Rule-fired verdict:
   `actionClass = rule.label`, `confidence = 1.0`, `evidence = "rule: <name>"`,
   `actionType = null`, `dueDate`/`senderImportance` from the item when present.
   Gmail ships zero rules → its path is unchanged.

3. **DRY.** Extract the duplicated `auto_include` verdict
   (`claude-classifier.ts:64` + `mock-classifier.ts:13`) into one shared
   engine helper both classifiers call.

4. **`Classification.actionClass` stays the 4-value Gmail enum in E3.** Widening
   it to manifest-derived labels (needed before HubSpot labels like
   `overdue_task` can parse) is deferred to the HubSpot-taxonomy epic.
   **Resolved in E6 (2026-07-08):** the spine now stores manifest-defined labels
   while Gmail keeps a separate ActionClass/UI drift guard.

5. **Drift guard = direct assertion against `ActionClass.options`** (lighter than
   E5's duplicated literal). `default-taxonomy.ts` resolves Gmail taxonomy
   straight from the validated `GMAIL_MANIFEST`, then
   `assertLabelsMatchEnum(resolved.labels, ActionClass.options)` at module load —
   throws if the manifest label set != the 4 spine classes. One source of truth
   (the manifest), one invariant (matches the compile-time enum). Closes the
   codex #1 type/runtime split.

6. **Precision floor in E3.** Extend the eval run to also report precision + FP
   count for Gmail and soft-gate on a material drop vs baseline. Recall stays the
   hard release blocker; precision is a tripwire (rule auto-includes are a new
   precision vector recall can't see).

7. **Named boundary artifact.** One canonical `renderSystemPrompt(taxonomy)` owns
   the SYSTEM composition — E3 must not leave scattered scaffold strings in
   `claude-classifier.ts`.

8. **Pinned rule-op semantics.** `equals`/`notEquals` string-exact; `before`/
   `after` parse ISO dates (non-date → no-match); `isEmpty`/`isNotEmpty` on
   missing/empty; **missing field → no-match** (never throw); no numeric coercion.

## Classify pipeline (after E3)

```
RawMessage
   │
   ▼
prefilter(msg) ── "auto_include" ──►  autoIncludeVerdict(msg)  ──►  Classification
   │  (shared helper — Decision 3)                                    (needs_action/0.9)
   │  "unknown"
   ▼
applyRules(taxonomy.rules, item) ── first match ──►  synthesized verdict  ──►  Classification
   │  (Gmail: [] → always null)                       (label/1.0/"rule: …")
   │  null
   ▼
LLM call
   system: renderSystemPrompt(taxonomy)   ◄── scaffold + {label:desc} + framing
   tools:  [record_triage] enum = taxonomy.labels.map(name)
   user:   renderPrompt(msg)              ◄── unchanged (subject/from/labels/body/thread)
   │
   ▼
Classification.parse(toolUse.input)   ◄── zod trust boundary (unchanged)
```

## Files

| File | Change |
|------|--------|
| `src/classify/taxonomy.ts` | NEW — `resolveTaxonomy(manifest)`, `renderSystemPrompt(taxonomy)`, `applyRules(rules, item)` |
| `src/classify/default-taxonomy.ts` | NEW — Gmail taxonomy from `GMAIL_MANIFEST` + `assertLabelsMatchEnum` guard |
| `src/classify/claude-classifier.ts` | EDIT — consume resolved taxonomy; wire rules pass; use `renderSystemPrompt`; keep `renderPrompt` |
| `src/classify/mock-classifier.ts` | EDIT — call shared `autoIncludeVerdict` |
| `src/classify/prefilter.ts` (or new) | EDIT/NEW — home for `autoIncludeVerdict` |
| `src/manifest/examples/gmail.manifest.json` | EDIT — trim `promptTemplate` to framing |
| `src/eval/run.ts` | EDIT — precision floor vs baseline |
| `src/classify/taxonomy.test.ts` | NEW |
| `src/classify/default-taxonomy.test.ts` | NEW |

Call sites (`eval/run.ts`, `pipeline/deps.ts`) construct classifiers zero-arg;
`ClaudeClassifier` defaults to the Gmail resolved taxonomy → **no call-site change**.

## Test plan (coverage target: 100% of new paths)

- `resolveTaxonomy`: labels→enum; scaffold+framing→SYSTEM; Tier<1 (no taxonomy) → throw.
- `applyRules`: each op (`equals`/`notEquals`/`before`/`after`/`isEmpty`/`isNotEmpty`);
  first-match precedence; missing field → no-match; no match → null; synthesized
  verdict is `Classification`-valid (contract test vs `spine/types.ts`).
- `default-taxonomy`: drift guard throws when a synthetic manifest label set !=
  `ActionClass.options`.
- **Regression (CRITICAL):** zero-rules Gmail path unchanged — a **prompt-snapshot
  test** asserting the composed Gmail SYSTEM + tool enum renders to the reviewed
  text (proves the real-path prompt didn't silently move).
- **[→EVAL]:** `npm run eval:mock` stays green (mock is prompt-independent);
  `npm run eval` real ≥0.95 recall AND no material precision/FP regression.

## Failure modes

| Codepath | Realistic prod failure | Test? | Error handling? | User sees? |
|----------|------------------------|-------|-----------------|-----------|
| `resolveTaxonomy` | manifest missing taxonomy (Tier<1) | yes (throw test) | throws at load | startup crash (loud, correct) |
| drift guard | manifest label ≠ ActionClass | yes | throws at load | startup crash (loud — the point) |
| `applyRules` | rule reads missing field | yes | no-match (never throws) | falls through to LLM |
| composed SYSTEM | prompt drift drops recall | prompt-snapshot + eval | eval gate blocks | queue misses (gate catches pre-merge) |
| rule auto-include | over-flags → precision drop | precision floor | soft-gate warns | noisy queue (floor catches) |

No silent-failure critical gaps: every new path either has a test + a loud
failure, or falls through to the existing LLM path.

## NOT in scope

- **Widening `Classification.actionClass`** to manifest-derived labels — deferred
  to the HubSpot-taxonomy epic (Decision 4). Resolved in E6.
- **Rule conflict / unreachable-rule detection** (codex #4) — first-match-wins
  with documented precedence is minimal-correct; validation warnings are a
  manifest-integrity follow-up. → TODO.
- **HubSpot taxonomy** — HubSpot manifest is Tier 0 (no taxonomy) until its epic.
  Resolved in E6: HubSpot is now Tier 1 with rules + corpus gate.
- **Per-vendor CI eval gate** — E6 owns the frozen corpus + CI wiring; E3 only
  adds the precision floor to the existing Gmail run.

## Implementation Tasks

Synthesized from this review's findings. Checkbox as you ship.

- [ ] **T1 (P1, human: ~2h / CC: ~20min)** — classify — `taxonomy.ts`:
  `resolveTaxonomy` + `renderSystemPrompt` (Decisions 1, 7)
  - Files: `src/classify/taxonomy.ts`
  - Verify: `taxonomy.test.ts` green
- [ ] **T2 (P1, human: ~2h / CC: ~20min)** — classify — `applyRules` evaluator,
  6 ops with pinned semantics (Decisions 2, 8)
  - Files: `src/classify/taxonomy.ts`
  - Verify: per-op unit tests + contract test vs `spine/types.ts`
- [ ] **T3 (P1, human: ~1h / CC: ~10min)** — classify — `default-taxonomy.ts` +
  `assertLabelsMatchEnum` guard (Decision 5)
  - Files: `src/classify/default-taxonomy.ts`
  - Verify: `default-taxonomy.test.ts` (guard throws on mismatch)
- [ ] **T4 (P1, human: ~1.5h / CC: ~15min)** — classify — rewire
  `ClaudeClassifier` onto resolved taxonomy + rules pass; keep `renderPrompt`
  (Decisions 1, 2)
  - Files: `src/classify/claude-classifier.ts`
  - Verify: prompt-snapshot regression test
- [ ] **T5 (P2, human: ~30min / CC: ~5min)** — classify — extract shared
  `autoIncludeVerdict` (Decision 3)
  - Files: `src/classify/prefilter.ts`, `claude-classifier.ts`, `mock-classifier.ts`
  - Verify: both classifiers call it; unit test
- [ ] **T6 (P2, human: ~30min / CC: ~10min)** — manifest — trim Gmail
  `promptTemplate` to framing (Decision 1)
  - Files: `src/manifest/examples/gmail.manifest.json`
  - Verify: `npm run manifest:check` green; drift guard green
- [ ] **T7 (P2, human: ~1h / CC: ~15min)** — eval — precision/FP floor vs baseline
  (Decision 6)
  - Files: `src/eval/run.ts`
  - Verify: `npm run eval:mock`; precision reported + soft-gates
- [ ] **T8 (P3, TODO)** — manifest — rule conflict/unreachable-rule validation
  (codex #4, deferred)

## Parallelization

- **Lane A (sequential, shared `classify/`):** T1 → T2 → T4 → T5. Core classifier
  work, one module.
- **Lane B (independent):** T3 depends only on T1's `resolveTaxonomy` signature —
  start once T1 lands.
- **Lane C (independent):** T6 (manifest) + T7 (eval) touch different modules,
  run parallel to Lane A.

Order: land T1 first (unblocks A + B), then run Lane A serially with C in
parallel. Merge, then the eval + prompt-snapshot verification pass.

## REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Codex Review | `/codex review` | Independent 2nd opinion | 1 | issues_found | 8 raised, 6 folded / 1 already-satisfied / 1 deferred |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | clean | 3 issues, 0 critical gaps, all resolved |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | — (backend/prompt only) |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

- **CODEX:** 8 findings via outside voice; folded #1/#2/#5/#7/#8 + DRY, verified #3 already contract-safe, deferred #4 (conflict detection) to T8.
- **CROSS-MODEL:** both models agree the labels-match-enum invariant is mandatory (resolved as a direct `ActionClass.options` assertion) and that recall-only is insufficient (added precision floor). No unresolved disagreement.
- **VERDICT:** ENG CLEARED — ready to implement (E3, 8 tasks, precision floor + prompt-snapshot regression as the gate backstops).

NO UNRESOLVED DECISIONS
