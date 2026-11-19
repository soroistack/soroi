import { Plus } from "lucide-react";
import { SectionIntro } from "~/features/landing/components/SectionIntro";

const QUESTIONS = [
  {
    question: "Do I need a Hetzner account?",
    answer:
      "Yes. Dokkr works with an API token from your own Hetzner project. The servers are yours, Hetzner bills you directly, and Dokkr adds nothing to the price.",
  },
  {
    question: "What can I deploy?",
    answer:
      "Anything with a Dockerfile. Without one, Dokkr detects Node, PHP, Python, Go and static sites and builds them. Web apps, APIs, bots and background workers all fit.",
  },
  {
    question: "Can I SSH in?",
    answer:
      "Yes. Every server is a normal Ubuntu server with your SSH key on it, and the default firewall allows SSH. Dokkr never sets a root password.",
  },
  {
    question: "What if I stop using Dokkr?",
    answer:
      "Nothing is locked in. Your code stays in your Git repository, apps run as standard Docker containers, and your databases are plain Postgres that you can copy out with pg_dump at any time.",
  },
  {
    question: "What about my domains?",
    answer:
      "They stay at your registrar. Point an A record at your server and add the domain to an app. Dokkr gets the HTTPS certificate and renews it.",
  },
  {
    question: "How do backups work?",
    answer:
      "Every night Dokkr dumps each app database, encrypts it and uploads it to an Object Storage bucket with Object Lock. For 30 days nobody can delete or change a copy, not even with your own keys. You can also turn on Hetzner's daily server backups for each server.",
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
        <p>Short answers to the usual ones.</p>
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
