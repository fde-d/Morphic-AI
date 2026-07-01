// First-sync placeholder: skeleton cards, not a spinner on a blank screen
// (design state coverage). Purely decorative — hidden from the a11y tree.
export function SkeletonCard() {
  return (
    <div className="card card--skeleton" aria-hidden="true">
      <div className="sk sk--avatar" />
      <div className="sk sk--line sk--w60" />
      <div className="sk sk--line sk--w90" />
      <div className="sk sk--line sk--w40" />
    </div>
  );
}
