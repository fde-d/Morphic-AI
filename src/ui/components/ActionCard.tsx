import type { ClassifiedEmail } from "../../spine/types.js";
import type { DueTone } from "../format.js";
import { actionTypeLabel, bandDisplay, confidencePct, duePill, importanceLabel } from "../format.js";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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

// Urgency is the only saturated color on a card (design decision, unchanged).
const DUE_TONE: Record<DueTone, string> = {
  overdue: "bg-red-50 text-red-700 border-red-200",
  today: "bg-red-50 text-red-700 border-red-200",
  week: "bg-amber-50 text-amber-700 border-amber-200",
  later: "bg-muted text-muted-foreground border-transparent",
};

const DOT_TONE: Record<"high" | "medium" | "low", string> = {
  high: "bg-green-600",
  medium: "bg-amber-500",
  low: "bg-red-600",
};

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

  const confidenceLine = (
    <>
      <span className={cn("size-2 rounded-full", DOT_TONE[band.tone])} aria-hidden="true" />
      {band.label} · {pct}
    </>
  );

  return (
    <Card role="article" aria-label={`Email from ${from.name}: ${subject}`}>
      <CardHeader className="flex items-start gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary"
          aria-hidden="true"
        >
          {initials(from.name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-sm font-semibold">{from.name}</span>
          <Badge
            variant="secondary"
            className={cn(
              classification.senderImportance === "high" && "bg-primary/10 text-primary",
              classification.senderImportance === "low" && "text-muted-foreground",
            )}
          >
            {importanceLabel(classification.senderImportance)}
          </Badge>
        </div>
        {pill && (
          <Badge variant="outline" className={cn("shrink-0 font-bold", DUE_TONE[pill.tone])} title="When this is due">
            {pill.label}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-2">
        <p className="text-[15px] leading-snug font-medium">{subject}</p>

        <div className="flex flex-wrap items-center gap-2">
          {chip && (
            <Badge variant="secondary" className="text-[11px] font-bold uppercase tracking-wide">
              {chip}
            </Badge>
          )}
          {canCheck ? (
            <button
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground hover:underline"
              onClick={() => onOpen?.(email.id)}
              aria-label={`${band.label}, ${pct} confident — check this email in Gmail`}
            >
              {confidenceLine}
              <span>— tap to check</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">{confidenceLine}</span>
          )}
        </div>

        <p className="text-[13px] leading-normal text-muted-foreground">
          <span className="font-bold">Why:</span> “{classification.evidence}”
        </p>
      </CardContent>

      {!readOnly && (
        <CardFooter className="gap-2">
          <Button variant="outline" className="flex-1" onClick={() => onDone?.(email.id)} aria-label="Mark done">
            Done
          </Button>
          <Button variant="outline" className="flex-1" onClick={() => onSnooze?.(email.id)} aria-label="Snooze">
            Snooze
          </Button>
          <Button className="flex-1" onClick={() => onOpen?.(email.id)} aria-label="Open or draft a reply">
            {classification.actionType === "reply" ? "Draft" : "Open"}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
