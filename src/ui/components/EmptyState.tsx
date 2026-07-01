// The best moment in the product: nothing to do. A calm success beat, not a
// "no items found" error (design decision 5).
export function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center" role="status">
      <div
        className="flex size-12 items-center justify-center rounded-full bg-green-100 text-xl text-green-700"
        aria-hidden="true"
      >
        ✓
      </div>
      <h2 className="text-lg font-semibold">You're all caught up</h2>
      <p className="text-sm text-muted-foreground">No emails need a reply or action right now.</p>
    </div>
  );
}
