import { RingGuide } from "~/features/landing/components/RingGuide";
import { cssVars } from "~/features/landing/css-vars";
import { useT } from "~/features/i18n/use-t";

// Two slow rings behind the headline. Each ring rotates as one composited layer.
// Quiet labels name the parts on wide screens: the server, its apps and a database.
export function HeroRings() {
  const t = useT();
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -top-24 -right-40 -z-10 size-[30rem] opacity-35 sm:-right-24 sm:size-[38rem] sm:opacity-70 lg:-top-16 lg:right-[-6rem] lg:size-[44rem]"
    >
      <div className="bg-ion/10 absolute inset-[38%] rounded-full blur-3xl" />
      <div className="border-ion/40 absolute inset-[44%] rounded-full border shadow-[0_0_40px_-8px_var(--color-ion)]">
        <span className="text-fg-subtle absolute top-full left-1/2 mt-3 hidden -translate-x-1/2 font-mono text-xs whitespace-nowrap lg:inline">
          {t("landing.heroRings.yourServer")}</span>
      </div>
      <div
        className="ring-spin absolute inset-[24%]"
        style={cssVars({ "--spin": "48s" })}
      >
        <div className="border-line-strong absolute inset-0 rounded-full border" />
        <RingGuide
          className="top-1/2 left-0"
          spin="48s"
          counter="ring-spin-reverse"
          label={t("landing.heroRings.appDeploying")}
        >
          <span className="bg-flare size-2 rounded-full shadow-[0_0_10px_var(--color-flare)]" />
        </RingGuide>
      </div>
      <div
        className="ring-spin-reverse absolute inset-[6%]"
        style={cssVars({ "--spin": "90s" })}
      >
        <div className="border-line absolute inset-0 rounded-full border border-dashed" />
        <RingGuide
          className="top-0 left-1/3"
          spin="90s"
          counter="ring-spin"
          label="app"
        >
          <span className="bg-ion size-1.5 rounded-full shadow-[0_0_8px_var(--color-ion)]" />
        </RingGuide>
        <RingGuide
          className="right-[12%] bottom-[10%]"
          spin="90s"
          counter="ring-spin"
          label="postgres"
        >
          <span className="bg-fg/70 size-1 rounded-full" />
        </RingGuide>
      </div>
    </div>
  );
}
