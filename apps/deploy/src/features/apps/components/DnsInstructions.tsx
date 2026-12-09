import { apexOf, recordNameIn } from "~/features/apps/dns-record";
import { useT } from "~/features/i18n/use-t";
import { CopyButton } from "~/ui/CopyButton";

export function DnsInstructions({
  domain,
  ipv4,
}: {
  domain: string;
  ipv4: string;
}) {
  const t = useT();
  const zone = apexOf(domain);
  const name = recordNameIn(domain, zone);

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-canvas/60 border-line rounded-control grid grid-cols-[4rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border px-3 py-2 font-mono text-xs">
        <span className="text-fg-subtle">{t("apps.dnsInstructions.type")}</span>
        <span className="text-fg-subtle">{t("apps.dnsInstructions.name")}</span>
        <span className="text-fg-subtle">
          {t("apps.dnsInstructions.value")}
        </span>
        <span />
        <span className="text-fg">A</span>
        <span className="text-fg truncate">{name}</span>
        <span className="text-fg">{ipv4}</span>
        <CopyButton
          value={ipv4}
          label={t("apps.dnsInstructions.ipv4Address")}
        />
      </div>
      <ol className="text-fg-muted flex list-decimal flex-col gap-1 pl-5 text-[0.8125rem]">
        <li>
          {t("apps.dnsInstructions.signInWhereThe")}
          <span className="text-fg">{zone}</span>{" "}
          {t("apps.dnsInstructions.isManagedUsuallyThe")}
        </li>
        <li>
          {t("apps.dnsInstructions.findTheARecord")}
          <span className="text-fg font-mono">{name}</span>
          {t("apps.dnsInstructions.ifItExistsFor")}
          <span className="text-fg font-mono">{ipv4}</span>
          {t("apps.dnsInstructions.ifItDoesNot")}
        </li>
        <li>{t("apps.dnsInstructions.deleteAnyAaaaOr")}</li>
        <li>{t("apps.dnsInstructions.saveSoroiDeployChecks")}</li>
      </ol>
    </div>
  );
}
