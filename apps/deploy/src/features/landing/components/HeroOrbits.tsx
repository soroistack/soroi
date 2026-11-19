import { cssVars } from "~/features/landing/css-vars";

// Two slow orbits behind the headline. Each ring rotates as one composited layer.
export function HeroOrbits() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -top-24 -right-40 -z-10 size-[30rem] opacity-35 sm:-right-24 sm:size-[38rem] sm:opacity-70 lg:-top-16 lg:right-[-6rem] lg:size-[44rem]"
    >
      <div className="bg-ion/10 absolute inset-[38%] rounded-full blur-3xl" />
      <div className="border-ion/40 absolute inset-[44%] rounded-full border shadow-[0_0_40px_-8px_var(--color-ion)]" />
      <div
        className="orbit-spin absolute inset-[24%]"
        style={cssVars({ "--spin": "48s" })}
      >
        <div className="border-line-strong absolute inset-0 rounded-full border" />
        <span className="bg-flare absolute top-1/2 -left-1 size-2 rounded-full shadow-[0_0_10px_var(--color-flare)]" />
      </div>
      <div
        className="orbit-spin-reverse absolute inset-[6%]"
        style={cssVars({ "--spin": "90s" })}
      >
        <div className="border-line absolute inset-0 rounded-full border border-dashed" />
        <span className="bg-ion absolute -top-1 left-1/3 size-1.5 rounded-full shadow-[0_0_8px_var(--color-ion)]" />
        <span className="bg-fg/70 absolute right-[12%] bottom-[10%] size-1 rounded-full" />
      </div>
    </div>
  );
}
