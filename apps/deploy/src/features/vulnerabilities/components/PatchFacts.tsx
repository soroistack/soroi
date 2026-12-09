import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { useFormat } from "~/features/i18n/use-t";
import { useT } from "~/features/i18n/use-t";

export function PatchFacts({ patch }: { patch: PatchView }) {
  const t = useT();
  const format = useFormat();
  const rows: [string, React.ReactNode][] = [];
  if (patch.affected) rows.push(["Affected", patch.affected]);
  rows.push([
    t("vulnerabilities.patchFacts.fixedIn"),
    patch.fix ?? t("vulnerabilities.patchFacts.noFixedVersionYet"),
  ]);
  if (patch.reportedAt) rows.push(["Reported", format.date(patch.reportedAt)]);
  if (patch.publishedAt)
    rows.push([
      t("vulnerabilities.patchFacts.madePublic"),
      format.date(patch.publishedAt),
    ]);
  rows.push([
    t("vulnerabilities.patchFacts.fixReleased"),
    patch.fixReleasedAt
      ? format.date(patch.fixReleasedAt)
      : patch.fix
        ? t("vulnerabilities.patchFacts.notTaggedYet")
        : t("vulnerabilities.patchFacts.noFixYet"),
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
        {d.fix ? `: ${d.fix}` : ""}, {format.date(d.date)}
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
