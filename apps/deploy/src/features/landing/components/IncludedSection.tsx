import {
  DatabaseBackup,
  Gauge,
  History,
  KeyRound,
  Lock,
  ShieldCheck,
  Variable,
} from "lucide-react";
import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { useT } from "~/features/i18n/use-t";

const ITEMS = [
  {
    icon: Lock,
    title: "landing.included.automaticHttps",
    text: "landing.included.certificatesForEveryDomain",
  },
  {
    icon: ShieldCheck,
    title: "landing.included.securityPatches",
    text: "landing.included.everyServerInstallsSecurity",
  },
  {
    icon: KeyRound,
    title: "landing.included.firewallAndSshKeys",
    text: "landing.included.aDefaultFirewallAnd",
  },
  {
    icon: DatabaseBackup,
    title: "landing.included.lockedDatabaseCopies",
    text: "landing.included.everyNightEachDatabase",
  },
  {
    icon: History,
    title: "landing.included.liveLogsAndRollback",
    text: "landing.included.watchBuildsAndApp",
  },
  {
    icon: Gauge,
    title: "landing.included.autoOrReservedResources",
    text: "landing.included.idleAppsShareMemory",
  },
  {
    icon: Variable,
    title: "landing.included.envVarsAndA",
    text: "landing.included.pasteAEnvFile",
  },
] as const;

export function IncludedSection() {
  const t = useT();
  return (
    <section
      aria-labelledby="included-heading"
      className="flex flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="included-heading" title={t("landing.includedSection.whatSIncluded")}>
        <p>{t("landing.includedSection.thePartsYouWould")}</p>
      </SectionIntro>
      <Reveal>
        <dl className="border-line grid border-t sm:grid-cols-2 sm:gap-x-12">
          {ITEMS.map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="border-line grid grid-cols-[1.25rem_minmax(0,1fr)] content-start gap-x-4 gap-y-1 border-b py-5"
            >
              <Icon aria-hidden className="text-fg-subtle mt-0.5 size-5" />
              <dt className="text-fg font-medium">{t(title)}</dt>
              <dd className="text-fg-muted col-start-2 text-[0.9375rem]">
                {t(text)}
              </dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}
