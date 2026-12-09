import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";

const DOT: Record<string, string> = {
  malware: "bg-danger",
  exploited: "bg-danger",
  critical: "bg-danger",
  high: "bg-flare",
  medium: "bg-plasma",
};

// Every CVE the patch fixes, worst first. Each dot has its severity as text for screen readers.
export function PatchCves({ patch }: { patch: PatchView }) {
  const t = useT();
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-fg text-sm font-medium">
        {patch.cves.length > 1
          ? t("vulnerabilities.patchCves.fixes", { count: patch.cves.length })
          : t("vulnerabilities.patchCves.source")}
      </h3>
      <ul className="flex flex-col gap-2 text-sm">
        {patch.cves.map((cve) => (
          <li
            key={cve.id}
            className="grid grid-cols-[0.5rem_auto_1fr] items-baseline gap-2.5"
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                DOT[cve.tone] ?? "bg-fg-subtle",
              )}
              aria-hidden
            />
            <a
              href={cve.url}
              target="_blank"
              rel="noreferrer"
              className="text-fg-subtle hover:text-fg font-mono text-xs"
            >
              {cve.id}
              <span className="sr-only"> ({cve.tone})</span>
            </a>
            <span className="text-fg-muted">{cve.title}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
