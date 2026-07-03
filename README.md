# gmail-triage

AI action triage for Gmail. Surfaces only the emails you owe a reply or action on,
keeps the rest one tap away, and lets an agent reshape the view. Students are the
launch beachhead; the tool is generic to any Gmail user.

Planning and design: [docs/planning/](docs/planning/). Release history:
[CHANGELOG.md](CHANGELOG.md). Deferred work: [TODOS.md](TODOS.md).

## Status

The full v1 pipeline is built and tested end to end:

```
Gmail ingest  ->  classify (prefilter + Claude)  ->  spine (typed, no bodies)  ->  PWA
                          |                                    |
                          +->  eval harness -> recall gate     +->  notify (push + daily digest)
```

Landed: real Gmail ingest (T1), eval harness (T2), classifier (T3), spine (T4),
PWA action queue (T5), NL malleable views (T6), write actions (T7), notifications
(T8), and per-card trust/confidence (T9). Remaining: Google OAuth verification +
CASA (T10, gates public launch) and growing the eval corpus.

## Run

```bash
npm install
npm test          # unit tests (157 across 27 files)
npm run eval:mock # eval the keyless heuristic baseline against the seed corpus
npm run eval      # eval the real Claude classifier (needs ANTHROPIC_API_KEY in .env)
```

The eval harness runs the classifier over a frozen labeled corpus
(`eval/corpus.seed.jsonl`) and gates on recall (default ≥95%). This is the loop the
product is built around: change the classifier, run `npm run eval`, read the number.

> The seed corpus is a 10-email placeholder. Replace it with 200+ of your own
> hand-labeled Gmail emails (see "The Assignment" in the design doc) before the
> recall number means anything.

## Layout

| Path | What |
|------|------|
| `src/spine/` | Typed data model — metadata + classification + evidence, **no email bodies** |
| `src/ingest/` | `Ingest` interface (poll now, push later) + in-memory mock |
| `src/classify/` | Include-only prefilter + Claude classifier (+ deterministic mock) |
| `src/eval/` | Corpus loader, recall/precision metrics, `npm run eval` CLI |
| `src/viewspec/` | NL instruction → JSON view-spec (Claude + keyless mock) |
| `src/actions/` | Write actions — archive/done/snooze with Gmail write-back |
| `src/notify/` | Push + daily digest for action emails (Web Push behind a `Notifier` port) |
| `src/ui/` | Web-first React UI (shadcn/ui + Tailwind) — action queue, "Everything else", NL view bar |
| `src/components/ui/` | shadcn/ui primitives — compose these, don't hand-roll new components |
| `src/server/` | Local API the PWA reads (`npm run server`) |
| `eval/` | Frozen labeled corpus |

## Key invariants

- **No email bodies are persisted.** Bodies are read transiently for classification
  and dropped; only metadata + a short evidence snippet survive into the spine.
- **The prefilter never excludes.** It can only auto-include obvious action emails
  or pass to the LLM — never drop a message, which would be a silent miss.
- **Recall over precision.** A false positive is a glance; a false negative is the
  missed email that costs you.

## Notifications (T8)

Two channels, both body-free:

- **Instant push** — only *high*-confidence action emails buzz (borderline items
  stay quiet; a wrong buzz erodes trust fastest). Sent right after each sync,
  once per email.
- **Daily digest** — every open action item, soonest deadline first, at
  `DIGEST_HOUR` (default 8am), or on demand via `POST /api/digest`.

Setup: `npx web-push generate-vapid-keys`, put the pair in `.env`, restart the
server, then tap the bell in the app's top bar. Without keys the server logs
notifications through a mock instead of pushing.

## Next

- T10: Google OAuth verification + CASA (write scope) — gates public launch.
- Grow the eval corpus from the 10-email seed to 200+ hand-labeled emails.
