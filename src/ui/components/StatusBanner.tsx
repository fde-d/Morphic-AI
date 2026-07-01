import { TriangleAlert } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// Never show stale data silently. When Gmail auth lapses (token expired/revoked,
// design failure mode 3) we surface an inline banner with a reconnect action
// instead of a quietly frozen queue.
interface Props {
  onReconnect: () => void;
}

export function StatusBanner({ onReconnect }: Props) {
  return (
    <Alert role="alert" className="flex items-center justify-between border-amber-200 bg-amber-50 text-amber-800">
      <div className="flex items-center gap-2">
        <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        <AlertTitle className="m-0">Reconnect Gmail to keep your queue current.</AlertTitle>
      </div>
      <Button size="sm" className="shrink-0 bg-amber-600 text-white hover:bg-amber-700" onClick={onReconnect}>
        Reconnect
      </Button>
    </Alert>
  );
}
