export function VisibilityBadge({ isPrivate }: { isPrivate: boolean }) {
  return (
    <span className="rounded border border-line px-1.5 text-xs leading-5 text-muted">{isPrivate ? "Private" : "Public"}</span>
  );
}
