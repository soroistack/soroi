import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { useT } from "~/features/i18n/use-t";

const STEPS = [
  {
    title: "landing.how.connectGithub",
    text: "landing.how.installTheGithubApp",
    sample: "github.com/you/combobulator",
  },
  {
    title: "landing.how.push",
    text: "landing.how.everyPushToYour",
    sample: "git push origin main",
  },
  {
    title: "landing.how.liveWithHttps",
    text: "landing.how.soroiDeployBuildsOn",
    sample: "https://combobulator.app",
  },
] as const;

export function HowItWorks() {
  const t = useT();
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="flex scroll-mt-8 flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="how-heading" title={t("landing.howItWorks.howItWorks")}>
        <p>
          {t("landing.howItWorks.soroiDeployUsesYour")}</p>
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
                <h3 className="text-fg text-lg font-medium">{t(step.title)}</h3>
                <p className="text-fg-muted max-w-[34ch] text-[0.9375rem]">
                  {t(step.text)}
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
