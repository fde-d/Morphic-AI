import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ClassifiedEmail } from "../../spine/types.js";
import { ActionCard } from "./ActionCard.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";

// The escape hatch (design T1 safety fallback / decision 3): FYI + ignore mail is
// never hard-hidden, only one tap away. A misclassified action email is always
// recoverable here, which is what makes the queue trustworthy.
interface Props {
  emails: ClassifiedEmail[];
  // Web-first: the desktop sidebar opens it by default so recoverable mail is
  // visible without a tap; mobile keeps it collapsed to protect the queue.
  defaultOpen?: boolean;
}

export function EverythingElse({ emails, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  if (emails.length === 0) return null;

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button
          variant="outline"
          className="h-11 w-full justify-between bg-card"
          aria-expanded={open}
          aria-controls="everything-else-list"
        >
          <span>Everything else ({emails.length})</span>
          {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent id="everything-else-list" className="mt-2 flex flex-col gap-2">
        {emails.map((email) => (
          <ActionCard key={email.id} email={email} readOnly />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
