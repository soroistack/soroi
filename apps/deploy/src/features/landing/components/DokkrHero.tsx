import { Link } from "@tanstack/react-router";
import { HeroOrbits } from "~/features/landing/components/HeroOrbits";
import { buttonVariants } from "~/ui/button-variants";

const FACTS = [
  "git push deploys",
  "Zero-downtime swaps",
  "HTTPS by default",
  "Postgres per app",
  "Locked nightly backups",
] as const;

export function DokkrHero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative flex flex-col gap-8 pt-16 pb-20 sm:pt-24 sm:pb-28"
    >
      <HeroOrbits />
      <span className="border-line bg-raised/40 rounded-chip text-fg-muted w-fit border px-2.5 py-1 font-mono text-xs">
        for Hetzner Cloud
      </span>
      <h1
        id="hero-heading"
        className="font-display text-fg max-w-[16ch] text-[2.5rem] leading-[1.02] font-medium tracking-tight sm:text-[4rem]"
      >
        Your apps on your own server.
      </h1>
      <p className="text-fg-muted max-w-[52ch] text-lg sm:text-xl">
        Push to GitHub. Dokkr builds it, ships it with zero downtime and serves
        it over HTTPS, on a Hetzner server you own. Many small apps share one
        box. Hetzner bills you directly.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/sign-in"
          className={buttonVariants({ variant: "primary", size: "lg" })}
        >
          Sign in
        </Link>
        <a
          href="#how-it-works"
          className={buttonVariants({ variant: "ghost", size: "lg" })}
        >
          How it works
        </a>
      </div>
      <ul className="text-fg-subtle flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs">
        {FACTS.map((fact) => (
          <li key={fact} className="flex items-center gap-2">
            <span className="bg-ion size-1.5 rounded-full" />
            {fact}
          </li>
        ))}
      </ul>
    </section>
  );
}
