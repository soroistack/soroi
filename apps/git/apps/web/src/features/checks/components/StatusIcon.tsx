import { Icon } from "~/ui/Icon";

const style = {
  success: { name: "check", className: "text-ion", label: "Checks passed" },
  failure: { name: "cross", className: "text-danger", label: "Checks failed" },
  error: { name: "cross", className: "text-danger", label: "Checks failed" },
  pending: { name: "dot", className: "text-accent", label: "Checks running" },
} as const;

function isKnown(state: string): state is keyof typeof style {
  return state in style;
}

export function StatusIcon({
  state,
  className = "size-4",
}: {
  state?: string;
  className?: string;
}) {
  if (!state || !isKnown(state)) return null;
  const s = style[state];
  return (
    <span
      title={s.label}
      aria-label={s.label}
      className={`inline-grid shrink-0 place-items-center ${s.className} ${className}`}
    >
      {state === "pending" ? (
        <span className="animate-breathe bg-accent shadow-glow-accent size-2 rounded-full" />
      ) : (
        <Icon name={s.name} className="size-full" />
      )}
    </span>
  );
}
