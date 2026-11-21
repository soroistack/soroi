import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { formatDay } from "~/features/vulnerabilities/vulnerabilities";

export function PatchFacts({ patch }: { patch: PatchView }) {
  const rows: [string, React.ReactNode][] = [];
  if (patch.affected) rows.push(["Affected", patch.affected]);
  rows.push(["Fixed in", patch.fix ?? "No fixed version yet"]);
  if (patch.reportedAt) rows.push(["Reported", formatDay(patch.reportedAt)]);
  if (patch.publishedAt)
    rows.push(["Made public", formatDay(patch.publishedAt)]);
  rows.push([
    "Fix released",
    patch.fixReleasedAt
      ? formatDay(patch.fixReleasedAt)
      : patch.fix
        ? "Not tagged yet"
        : "No fix yet",
  ]);
  for (const d of patch.distro)
    rows.push([
      d.name,
      <>
        <a
          href={d.url}
          target="_blank"
          rel="noreferrer"
          className="text-fg decoration-fg-subtle hover:decoration-fg underline underline-offset-2"
        >
          {d.id}
        </a>
        {d.fix ? `: ${d.fix}` : ""}, {formatDay(d.date)}
      </>,
    ]);

  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-5 gap-y-1.5 text-sm">
      {rows.map(([label, value], index) => (
        <div key={index} className="contents">
          <dt className="text-fg-subtle">{label}</dt>
          <dd className="text-fg font-mono text-[0.8125rem] tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
