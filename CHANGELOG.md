# Changelog

All notable changes to gmail-triage are documented here.
Format: [X.Y.Z.W] - YYYY-MM-DD with Added / Changed / Fixed / Removed sections.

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
