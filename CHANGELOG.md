# Changelog

All notable changes to gmail-triage are documented here.
Format: [X.Y.Z.W] - YYYY-MM-DD with Added / Changed / Fixed / Removed sections.

## [0.1.2.0] - 2026-07-02

### Added

- Product direction: Morphic, the AI Forward-Deployed Engineer — connect a
  vendor account, answer an FDE-style interview, get a generated custom app
  over that vendor's data (docs/planning/product.md, reviewed end-to-end with
  a locked build order and a validation gate before elicitation code).
- FDE engine plan: elicitation layer, owned manifest contract with progressive
  tiers, tasks E-M and E8–E10 (docs/planning/fde-engine.md).
- Vendor/API research list covering 30+ candidate integrations
  (docs/planning/fde-vendor-api-list.md).
- Project backlog (TODOS.md) seeded from the review pipeline.

### Changed

- The Gmail inbox plan is now "instance #1" of the engine; its architecture
  and build tasks stand unchanged (docs/planning/design.md, planning README).

### Fixed

- Test runner no longer crashes when the tool-owned `.gstack/` state directory
  is permission-locked (vitest crawl exclusion).

## [0.1.1.0] - 2026-07-01

### Fixed

- "Show as a deadline calendar" (and any "deadline"/"due" instruction) now shows
  every email that has a due date, instead of rendering an empty view. A form due
  Friday is a deadline to you, even when the classifier files it as a form — the
  view now filters on "has a due date" rather than the internal deadline
  category, in both the instant offline interpreter and the Claude-powered one.
- Deadline views sort soonest-first by default; an explicit ordering in your
  instruction ("deadlines, newest first") still wins.

### Added

- Regression tests for the Claude view-generator's failure modes: malformed
  model output, off-topic instructions, missing tool responses, and API errors
  all safely fall back instead of breaking the view.
