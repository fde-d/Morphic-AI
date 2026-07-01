import { ArrowLeft } from "lucide-react";
import type { ViewModel } from "../../viewspec/apply.js";
import { ActionCard } from "./ActionCard.js";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Renders a generated view-spec (the malleable inbox, T6). Board/calendar views
// spread groups across columns on wide screens (web-first); list/table stay
// single-column. A visible header names the view and offers one tap back to the
// action queue — the user always has a way home (design decision 4 / T1 safety).
interface Props {
  view: ViewModel;
  onDone: (id: string) => void;
  onSnooze: (id: string) => void;
  onOpen: (id: string) => void;
  onBackToQueue: () => void;
}

export function CustomView({ view, onDone, onSnooze, onOpen, onBackToQueue }: Props) {
  const showHeaders = view.groups.length > 1 || view.groups[0]?.key !== "all";
  // Grouped layouts get columns on desktop; ungrouped stay a single stack.
  const columns = (view.layout === "board" || view.layout === "calendar") && view.groups.length > 1;

  return (
    <section aria-label={view.title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-base font-semibold">{view.title}</span>
          <span className="text-sm text-muted-foreground">
            {view.total} {view.total === 1 ? "email" : "emails"}
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={onBackToQueue}>
          <ArrowLeft aria-hidden="true" /> Action queue
        </Button>
      </div>

      {view.total === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground" role="status">
          No emails match this view. Nothing is lost — tap “Action queue” to go back.
        </p>
      ) : (
        <div className={cn(columns && "grid gap-4 md:grid-cols-2 xl:grid-cols-3")}>
          {view.groups.map((g) => (
            <div className="mb-4 flex flex-col gap-2" key={g.key}>
              {showHeaders && (
                <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{g.label}</h2>
              )}
              {g.emails.map((email) => (
                <ActionCard key={email.id} email={email} onDone={onDone} onSnooze={onSnooze} onOpen={onOpen} />
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
