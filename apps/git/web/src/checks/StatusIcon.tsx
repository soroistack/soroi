import { Icon } from "../ui/Icon";

const style = {
  success: { name: "check", className: "text-add", label: "Checks passed" },
  failure: { name: "cross", className: "text-del", label: "Checks failed" },
  error: { name: "cross", className: "text-del", label: "Checks failed" },
  pending: { name: "dot", className: "text-accent animate-pulse", label: "Checks running" },
} as const;

export function StatusIcon({ state, className = "size-4" }: { state?: string; className?: string }) {
  if (!state || !(state in style)) return null;
  const s = style[state as keyof typeof style];
  return (
    <span title={s.label} aria-label={s.label} className={`inline-flex ${s.className}`}>
      <Icon name={s.name} className={className} />
    </span>
  );
}
