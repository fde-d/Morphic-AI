import type { ViewModel } from "../../viewspec/apply.js";
import { ActionCard } from "./ActionCard.js";

// Renders a generated view-spec (the malleable inbox, T6). Every layout maps to
// the same grouped card list for now; `layout` styles the container so board /
// calendar / table can diverge visually later without touching this data flow.
// A visible header names the view and offers one tap back to the action queue —
// the user always has a way home (design decision 4 / T1 safety).
interface Props {
  view: ViewModel;
  onDone: (id: string) => void;
  onSnooze: (id: string) => void;
  onOpen: (id: string) => void;
  onBackToQueue: () => void;
}

export function CustomView({ view, onDone, onSnooze, onOpen, onBackToQueue }: Props) {
  const showHeaders = view.groups.length > 1 || view.groups[0]?.key !== "all";

  return (
    <section className={`customview customview--${view.layout}`} aria-label={view.title}>
      <div className="customview__bar">
        <div>
          <span className="customview__title">{view.title}</span>
          <span className="customview__count">
            {view.total} {view.total === 1 ? "email" : "emails"}
          </span>
        </div>
        <button className="customview__back" onClick={onBackToQueue}>
          ← Action queue
        </button>
      </div>

      {view.total === 0 ? (
        <p className="customview__empty" role="status">
          No emails match this view. Nothing is lost — tap “Action queue” to go back.
        </p>
      ) : (
        view.groups.map((g) => (
          <div className="customview__group" key={g.key}>
            {showHeaders && <h2 className="customview__grouphead">{g.label}</h2>}
            {g.emails.map((email) => (
              <ActionCard
                key={email.id}
                email={email}
                onDone={onDone}
                onSnooze={onSnooze}
                onOpen={onOpen}
              />
            ))}
          </div>
        ))
      )}
    </section>
  );
}
