import {
  DatabaseBackup,
  Gauge,
  History,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { DEFAULT_BACKUP_RETENTION_DAYS } from "~/features/databases/databases";
import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";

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
    title: "Database backups",
    text: `Daily server backups. Postgres gets continuous backups and point-in-time restore, kept ${DEFAULT_BACKUP_RETENTION_DAYS} days.`,
  },
  {
    icon: History,
    title: "Live logs and rollback",
    text: "Watch builds and app logs as they happen. Roll back to any earlier deploy.",
  },
  {
    icon: Gauge,
    title: "Per-app limits",
    text: "Memory and CPU limits per app, so one app cannot slow down the rest.",
  },
  {
    icon: Sparkles,
    title: "An assistant that asks first",
    text: "Ask in plain words. Anything that costs money waits for your approval.",
  },
] as const;

export function IncludedSection() {
  return (
    <section
      aria-labelledby="included-heading"
      className="flex flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="included-heading" title="What's included">
        <p>The parts you would otherwise set up by hand, on every server.</p>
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
