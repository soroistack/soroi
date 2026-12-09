import { formatCents } from "~/features/billing/format-money";
import { AppMemoryList } from "~/features/landing/components/AppMemoryList";
import { Reveal } from "~/features/landing/components/Reveal";
import { RingDiagram } from "~/features/landing/components/RingDiagram";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { EXAMPLE_PRICES } from "~/features/landing/demo-plan";
import { useFormat } from "~/features/i18n/use-t";
import { Rich } from "~/features/i18n/components/Rich";
import { useT } from "~/features/i18n/use-t";

export function DensitySection() {
  const t = useT();
  const format = useFormat();
  return (
    <section
      aria-labelledby="density-heading"
      className="flex flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="density-heading" title={t("landing.densitySection.n10AppsOne7")}>
        <p>
          {t("landing.densitySection.smallAppsDonT")}</p>
      </SectionIntro>
      <Reveal className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <RingDiagram />
        <div className="flex flex-col gap-5">
          <AppMemoryList />
          <p className="text-fg-subtle text-sm">
            <Rich
              id="landing.densitySection.examplePrice"
              values={{ price: format.money(EXAMPLE_PRICES.smallServerCents) }}
              tags={{ price: (children) => <span className="text-fg font-mono">{children}</span> }}
            />
          </p>
        </div>
      </Reveal>
    </section>
  );
}
