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
    title: "Automatic HTTPS",
    text: "Certificates for every domain, renewed for you.",
  },
  {
    icon: ShieldCheck,
    title: "Security patches",
    text: "Every server installs security updates on its own.",
  },
  {
    icon: KeyRound,
    title: "Firewall and SSH keys",
    text: "A default firewall and your SSH keys. No root passwords.",
  },
  {
    icon: DatabaseBackup,
    title: "Locked database copies",
    text: "Every night, each database goes encrypted to a locked bucket. Nobody can delete a copy for 30 days.",
  },
  {
    icon: History,
    title: "Live logs and rollback",
    text: "Watch builds and app logs as they happen. Roll back to any earlier deploy.",
  },
  {
    icon: Gauge,
    title: "Auto or reserved resources",
    text: "Idle apps share memory and CPU. Apps that must stay fast get theirs reserved.",
  },
  {
    icon: Variable,
    title: "Env vars and a release command",
    text: "Paste a .env file. Run migrations before traffic moves to the new version.",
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
              <dt className="text-fg font-medium">{title}</dt>
              <dd className="text-fg-muted col-start-2 text-[0.9375rem]">
                {text}
              </dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}
