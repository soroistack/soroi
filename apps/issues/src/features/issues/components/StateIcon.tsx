import type { StateKind, Tone } from "~/features/workspaces/workspaces";
import { toneText } from "~/ui/tone-classes";

// Linear's status shapes: two arrows for triage, dashed for backlog, empty for todo, a filled share for work in
// progress, a check for done, a cross for canceled.
export function StateIcon({
  kind,
  tone,
  progress = 0.5,
  className = "size-3.5",
}: {
  kind: StateKind;
  tone: Tone;
  progress?: number;
  className?: string;
}) {
  const color = toneText[tone];
  return (
    <svg
      viewBox="0 0 14 14"
      className={`shrink-0 ${color} ${className}`}
      aria-hidden
    >
      {kind === "triage" && (
        <>
          <circle cx="7" cy="7" r="6.25" fill="currentColor" />
          <path
            d="M5.2 4.8L3 7l2.2 2.2M8.8 4.8L11 7 8.8 9.2"
            fill="none"
            stroke="var(--canvas)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === "backlog" && (
        <circle
          cx="7"
          cy="7"
          r="5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2.2 1.8"
        />
      )}
      {kind === "unstarted" && (
        <circle
          cx="7"
          cy="7"
          r="5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      )}
      {kind === "started" && (
        <>
          <circle
            cx="7"
            cy="7"
            r="5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d={pieSlice(progress)} fill="currentColor" />
        </>
      )}
      {kind === "completed" && (
        <>
          <circle cx="7" cy="7" r="6.25" fill="currentColor" />
          <path
            d="M4.4 7.2l1.8 1.8 3.5-3.7"
            fill="none"
            stroke="var(--canvas)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === "canceled" && (
        <>
          <circle cx="7" cy="7" r="6.25" fill="currentColor" />
          <path
            d="M5 5l4 4M9 5l-4 4"
            stroke="var(--canvas)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

// A pie wedge from 12 o'clock, clockwise, for `share` of the inner circle.
function pieSlice(share: number) {
  const r = 3;
  const angle = Math.min(Math.max(share, 0.05), 0.95) * Math.PI * 2;
  const x = 7 + r * Math.sin(angle);
  const y = 7 - r * Math.cos(angle);
  const large = angle > Math.PI ? 1 : 0;
  return `M7 7V${7 - r}A${r} ${r} 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z`;
}
