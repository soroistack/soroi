import { HeroOrbits } from "~/features/landing/components/HeroOrbits";
import { LaunchConsole } from "~/features/landing/components/LaunchConsole";

export function PromptHero({ prompt }: { prompt?: string }) {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative flex flex-col gap-8 pt-10 pb-16 sm:gap-10 sm:pt-20 sm:pb-24"
    >
      <HeroOrbits />
      <div className="flex flex-col gap-5">
        <h1
          id="hero-heading"
          className="font-display text-fg max-w-[15ch] text-[2.25rem] leading-[1.05] font-medium tracking-tight sm:text-[3.25rem]"
        >
          Put your apps online with one approval
        </h1>
        <p className="text-fg-muted max-w-[58ch] text-base sm:text-lg">
          Tell Orbit what you have. It plans a server, a database, your domain
          and deploys from GitHub or GitLab on Hetzner Cloud. You see the
          monthly price before anything exists.
        </p>
      </div>
      <div className="max-w-[52rem]">
        <LaunchConsole initialPrompt={prompt} />
      </div>
    </section>
  );
}
