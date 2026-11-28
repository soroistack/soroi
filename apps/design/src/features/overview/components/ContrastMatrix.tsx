import type { ContrastPair } from "~/features/overview/overview";
import { Link } from "@tanstack/react-router";
import { ContrastBadge } from "~/features/dev-mode/components/ContrastBadge";

function name(color: { hex: string; token: string | null }) {
  return color.token ? `$${color.token}` : color.hex;
}

// Each text color on each background it is used on, so a dev sees failing pairs at once.
export function ContrastMatrix({
  slug,
  pairs,
}: {
  slug: string;
  pairs: ContrastPair[];
}) {
  if (pairs.length === 0)
    return <p className="text-fg-muted text-sm">No text yet.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {pairs.map((pair) => (
        <li
          key={pair.key}
          className="border-line bg-surface flex items-center gap-4 rounded-2xl border p-3"
        >
          <span
            className="border-line grid size-14 shrink-0 place-items-center rounded-xl border text-xl font-semibold"
            style={{ background: pair.background.hex, color: pair.text.hex }}
          >
            Aa
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-fg truncate font-mono text-xs">
              {name(pair.text)} <span className="text-fg-subtle">on</span>{" "}
              {name(pair.background)}
            </span>
            <div className="flex items-center gap-2">
              <ContrastBadge ratio={pair.ratio} level={pair.level} />
              <span className="text-fg-subtle text-caption tabular-nums">
                {pair.uses === 1 ? "1 layer" : `${pair.uses} layers`}
              </span>
            </div>
          </div>
          <Link
            to="/p/$project"
            params={{ project: slug }}
            search={{ node: pair.exampleId }}
            className="text-accent text-caption shrink-0 hover:underline"
          >
            Show
          </Link>
        </li>
      ))}
    </ul>
  );
}
