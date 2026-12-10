// Shown next to a due date that has passed (F-10). The API decides and the page only shows it.
// The badge has the word on it, so it doesn't depend on colour alone.
export function OverdueBadge() {
  return <span className="badge text-bg-danger ms-2">Overdue</span>;
}
