import { Icon } from "../ui/Icon";

const style = {
  success: { name: "check", className: "text-ion", label: "Checks passed" },
  failure: { name: "cross", className: "text-danger", label: "Checks failed" },
  error: { name: "cross", className: "text-danger", label: "Checks failed" },
  pending: { name: "dot", className: "text-accent", label: "Checks running" },
} as const;

export function StatusIcon({ state, className = "size-4" }: { state?: string; className?: string }) {
  if (!state || !(state in style)) return null;
  const s = style[state as keyof typeof style];
  return (
    <span title={s.label} aria-label={s.label} className={`inline-grid shrink-0 place-items-center ${s.className} ${className}`}>
      {state === "pending" ? (
        <span className="size-2 animate-breathe rounded-full bg-accent shadow-glow-accent" />
      ) : (
        <Icon name={s.name} className="size-full" />
      )}
    </span>
  );
}
