import { useState } from "react";
import type { ClassifiedEmail } from "../../spine/types.js";
import { ActionCard } from "./ActionCard.js";

// The escape hatch (design T1 safety fallback / decision 3): FYI + ignore mail is
// never hard-hidden, only one tap away. A misclassified action email is always
// recoverable here, which is what makes the queue trustworthy.
interface Props {
  emails: ClassifiedEmail[];
}

export function EverythingElse({ emails }: Props) {
  const [open, setOpen] = useState(false);
  if (emails.length === 0) return null;

  return (
    <section className="else">
      <button
        className="else__toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="everything-else-list"
      >
        <span>Everything else ({emails.length})</span>
        <span className="else__chevron" aria-hidden="true">
          {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div id="everything-else-list" className="else__list">
          {emails.map((email) => (
            <ActionCard key={email.id} email={email} readOnly />
          ))}
        </div>
      )}
    </section>
  );
}
