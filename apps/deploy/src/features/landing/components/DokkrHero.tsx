import { Link } from "@tanstack/react-router";
import { HeroRings } from "~/features/landing/components/HeroRings";
import { buttonVariants } from "~/ui/button-variants";
import { useT } from "~/features/i18n/use-t";

const FACTS = [
  "landing.facts.gitPushDeploys",
  "landing.facts.zeroDowntimeSwaps",
  "landing.facts.httpsByDefault",
  "landing.facts.postgresPerApp",
  "landing.facts.lockedNightlyBackups",
] as const;

export function DokkrHero() {
  const t = useT();
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative flex flex-col gap-8 pt-16 pb-20 sm:pt-24 sm:pb-28"
    >
      <HeroRings />
      <h1
        id="hero-heading"
        className="font-display text-fg max-w-[16ch] text-[2.5rem] leading-[1.02] font-medium tracking-tight sm:text-[4rem]"
      >
        {t("landing.dokkrHero.yourAppsOnYour")}</h1>
      <p className="text-fg-muted max-w-[52ch] text-lg sm:text-xl">
        {t("landing.dokkrHero.pushToGithubSoroi")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/sign-in"
          className={buttonVariants({ variant: "primary", size: "lg" })}
        >
          {t("landing.dokkrHero.signIn")}</Link>
        <a
          href="#how-it-works"
          className={buttonVariants({ variant: "ghost", size: "lg" })}
        >
          {t("landing.dokkrHero.howItWorks")}</a>
      </div>
      <ul className="text-fg-subtle flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs">
        {FACTS.map((fact) => (
          <li key={fact} className="flex items-center gap-2">
            <span className="bg-ion size-1.5 rounded-full" />
            {t(fact)}
          </li>
        ))}
      </ul>
    </section>
  );
}
