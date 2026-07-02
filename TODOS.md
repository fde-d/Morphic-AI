# TODOS

Deferred work with enough context to pick up cold. Format: what / why / effort
(human → CC) / priority / dependencies.

## Deferred from CEO review 2026-07-02 (Morphic AI-FDE pivot)

- [ ] **Multi-app per user** — several generated apps side by side with an app
  registry. Why: one interview per workflow, users have more than one workflow.
  Effort: M → S. P2. Depends on: E8 shipped, app-spec `specVersion` stable.
- [ ] **Cross-vendor interview memory** — reuse profile facts ("sales manager,
  reports Mondays") across vendor interviews. Why: second interview should be
  shorter than the first. Effort: M → S. P3. Depends on: privacy/data-retention
  design (also gates the interview-corpus moat thesis in product.md — do this
  design before aggregating any interview data).
- [ ] **Template gallery** — role-based app-spec presets as interview
  shortcuts. Why: onboarding accelerant once compile path is proven. Effort:
  M → S. P3. Depends on: E10 eval green.
- [x] **Vendor manifest validation CLI** — RESOLVED 2026-07-02: reclassified
  core by DX cross-model consensus; now part of task E-M (`manifest:check`).
  Original entry kept for provenance: `morphic validate-manifest`. Why:
  connector authoring aid. Effort: S-M → S. P3. Decision gate: pre-merge
  review of E8; default DEFER if unaddressed.
- [ ] **Multi-user token encryption at rest** — Gmail/HubSpot OAuth tokens are
  stored with the single-user local pattern (`src/ingest/gmail/auth.ts`). Why:
  required before any second real user. Effort: M → S. P2. Depends on: first
  external user decision.
- [ ] **Team/permissions model design** — Codex CEO voice 2026-07-02: CRM/ops
  use cases want teams, shared permissions, audit; single-user posture may
  block adoption exactly when demand appears. Why: pre-design before first
  team customer, don't retrofit. Effort: L → M. P3. Depends on: target-user
  decision (due at v0 bar).
