import type { ClassifiedEmail } from "../../spine/types.js";
import { actionTypeLabel, bandDisplay, confidencePct, duePill, importanceLabel } from "../format.js";

// The core screen's atom. Every card carries its own trust display — a one-line
// "why flagged" + a confidence dot with text (never color-only) — so the user
// never has to open Gmail to sanity-check the call (design decision 1).

interface Props {
  email: ClassifiedEmail;
  onDone?: (id: string) => void;
  onSnooze?: (id: string) => void;
  onOpen?: (id: string) => void;
  // Everything-else cards render read-only (no action buttons).
  readOnly?: boolean;
}

export function ActionCard({ email, onDone, onSnooze, onOpen, readOnly = false }: Props) {
  const { from, subject, classification } = email;
  const pill = duePill(classification.dueDate);
  const band = bandDisplay(email.band);
  const pct = confidencePct(classification.confidence);
  const chip = actionTypeLabel(classification.actionType);
  // Borderline calls become a "tap to check" button that opens the real email,
  // so an unsure verdict is one tap from verification (T9 trust). Read-only
  // (Everything-else) cards have no open handler, so they stay static.
  const canCheck = band.actionable && !readOnly && Boolean(onOpen);

  return (
    <article className="card" aria-label={`Email from ${from.name}: ${subject}`}>
      <header className="card__head">
        <span className="avatar" aria-hidden="true">
          {initials(from.name)}
        </span>
        <div className="card__who">
          <span className="card__sender">{from.name}</span>
          <span className={`tag tag--imp-${classification.senderImportance}`}>
            {importanceLabel(classification.senderImportance)}
          </span>
        </div>
        {pill && (
          <span className={`due due--${pill.tone}`} title="When this is due">
            {pill.label}
          </span>
        )}
      </header>

      <p className="card__ask">{subject}</p>

      <div className="card__meta">
        {chip && <span className="chip">{chip}</span>}
        {canCheck ? (
          <button
            className={`conf conf--${band.tone} conf--tap`}
            onClick={() => onOpen?.(email.id)}
            aria-label={`${band.label}, ${pct} confident — check this email in Gmail`}
          >
            <span className="conf__dot" aria-hidden="true" />
            {band.label} · {pct} — tap to check
          </button>
        ) : (
          <span className={`conf conf--${band.tone}`}>
            <span className="conf__dot" aria-hidden="true" />
            {band.label} · {pct}
          </span>
        )}
      </div>

      <p className="card__why">
        <span className="card__why-label">Why:</span> “{classification.evidence}”
      </p>

      {!readOnly && (
        <div className="card__actions">
          <button className="act" onClick={() => onDone?.(email.id)} aria-label="Mark done">
            Done
          </button>
          <button className="act" onClick={() => onSnooze?.(email.id)} aria-label="Snooze">
            Snooze
          </button>
          <button className="act act--primary" onClick={() => onOpen?.(email.id)} aria-label="Open or draft a reply">
            {classification.actionType === "reply" ? "Draft" : "Open"}
          </button>
        </div>
      )}
    </article>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
