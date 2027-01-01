import { FONTS } from "~/features/designs/spec";
import { resolveFont } from "~/features/designs/tokens";
import { pagarTamm } from "~/features/landing/demo-posts";

const FIELDS = [
  ["Headline font", FONTS[pagarTamm.headlineFont].label],
  ["Corners", `${pagarTamm.radius} px`],
  ["Footer", pagarTamm.footer.split(" · ")[1]],
];

export function HeroLook() {
  return (
    <div className="design-card bg-surface flex grow flex-col">
      <div className="flex min-h-12 grow" aria-hidden>
        {Object.entries(pagarTamm.colors).map(([name, color]) => (
          <span key={name} className="grow" style={{ background: color }} />
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 px-5 pt-5 max-xl:pb-5">
        <span
          className="text-3xl leading-none font-extrabold whitespace-nowrap"
          style={{ fontFamily: resolveFont("$headline", pagarTamm) }}
        >
          {pagarTamm.name}
        </span>
        <span className="text-fg-muted text-sm">Your brand</span>
      </div>
      <dl className="flex flex-col gap-2 px-5 pt-4 pb-5 text-sm max-xl:hidden">
        {FIELDS.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-fg-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
