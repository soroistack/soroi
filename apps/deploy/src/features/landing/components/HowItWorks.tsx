import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";

const STEPS = [
  {
    title: "Connect GitHub or GitLab",
    text: "Install the Orbit GitHub App on a repository, or connect GitLab. Your code stays as it is.",
    sample: "github.com/you/combobulator",
  },
  {
    title: "Push",
    text: "Every push to your branch starts a deploy. Or call Orbit's deploy hook from your own CI.",
    sample: "git push origin main",
  },
  {
    title: "Live with HTTPS",
    text: "Orbit builds on your server and moves traffic to the new version. Earlier versions stay for rollback.",
    sample: "https://combobulator.app",
  },
] as const;

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="flex scroll-mt-8 flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="how-heading" title="How it works">
        <p>
          Orbit uses your Dockerfile. Without one, it detects Node, PHP, Python,
          Go and static sites and builds them for you.
        </p>
      </SectionIntro>
      <div className="relative">
        <div
          aria-hidden
          className="bg-line absolute top-4 right-[16%] left-[16%] hidden h-px overflow-hidden md:block"
        >
          <span className="progress-beam bg-ion/70 absolute inset-y-0 left-0 w-1/4 [animation-duration:3.2s]" />
        </div>
        <Reveal>
          <ol className="grid gap-10 md:grid-cols-3 md:gap-8">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-3 md:items-center md:text-center"
              >
                <span className="border-line-strong bg-canvas text-fg relative grid size-8 place-items-center rounded-full border font-mono text-sm">
                  {index + 1}
                </span>
                <h3 className="text-fg text-lg font-medium">{step.title}</h3>
                <p className="text-fg-muted max-w-[34ch] text-[0.9375rem]">
                  {step.text}
                </p>
                <code className="border-line bg-raised/50 rounded-chip text-fg-muted border px-2 py-1 font-mono text-xs">
                  {step.sample}
                </code>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>
    </section>
  );
}
