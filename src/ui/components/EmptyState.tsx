// The best moment in the product: nothing to do. A calm success beat, not a
// "no items found" error (design decision 5).
export function EmptyState() {
  return (
    <div className="empty" role="status">
      <div className="empty__check" aria-hidden="true">
        ✓
      </div>
      <h2 className="empty__title">You're all caught up</h2>
      <p className="empty__sub">No emails need a reply or action right now.</p>
    </div>
  );
}
