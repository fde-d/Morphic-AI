import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// First-sync placeholder: skeleton cards, not a spinner on a blank screen
// (design state coverage). Purely decorative — hidden from the a11y tree.
export function SkeletonCard() {
  return (
    <Card aria-hidden="true">
      <CardHeader className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <Skeleton className="h-4 w-3/5" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Skeleton className="h-4 w-[90%]" />
        <Skeleton className="h-4 w-2/5" />
      </CardContent>
    </Card>
  );
}
