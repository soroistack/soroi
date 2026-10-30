import { Plus } from "lucide-react";
import { DEFAULT_BACKUP_RETENTION_DAYS } from "~/features/databases/databases";
import { SectionIntro } from "~/features/landing/components/SectionIntro";

const QUESTIONS = [
  {
    question: "Do I need a Hetzner account?",
    answer:
      "No. Orbit runs your servers in its own Hetzner projects and bills your card. You never create a Hetzner account or handle an API token.",
  },
  {
    question: "What can I deploy?",
    answer:
      "Anything with a Dockerfile. Without one, Orbit detects Node, PHP, Python, Go and static sites and builds them. Web apps, APIs, bots and background workers all fit.",
  },
  {
    question: "Can I SSH in?",
    answer:
      "Yes. Every server is a normal Ubuntu server with your SSH key on it, and the default firewall allows SSH. Orbit never sets a root password.",
  },
  {
    question: "What if Orbit goes away?",
    answer:
      "Nothing is locked in. Your code stays in your Git repository, apps run as standard Docker containers, and your databases are plain Postgres that you can copy out with pg_dump at any time.",
  },
  {
    question: "Can Orbit buy my domain?",
    answer:
      "Yes. Search for a name, see the price for the first year and for each renewal, and buy it in one step. Orbit registers it in your name, hosts its DNS and renews it every year until you turn that off. You can also use a domain you already own.",
  },
  {
    question: "How do backups work?",
    answer: `Servers get daily backups. Postgres databases get a continuous archive plus weekly full and daily backups, kept ${DEFAULT_BACKUP_RETENTION_DAYS} days. You can restore to any moment in that window. A restore creates a new database server and never overwrites the original.`,
  },
] as const;

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="grid scroll-mt-8 grid-cols-[minmax(0,1fr)] items-start gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16"
    >
      <SectionIntro id="faq-heading" title="Questions">
        <p>Short answers. Ask the assistant for the long ones after sign-up.</p>
      </SectionIntro>
      <div className="border-line border-t">
        {QUESTIONS.map((item) => (
          <details key={item.question} className="group border-line border-b">
            <summary className="text-fg hover:text-ion flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium transition-colors duration-150 [&::-webkit-details-marker]:hidden">
              {item.question}
              <Plus
                aria-hidden
                className="text-fg-subtle size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-open:rotate-45"
              />
            </summary>
            <p className="text-fg-muted max-w-[62ch] pb-5 text-[0.9375rem]">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
