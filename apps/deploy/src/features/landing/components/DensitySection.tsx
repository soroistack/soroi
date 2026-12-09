import { formatCents } from "~/features/billing/format-money";
import { AppMemoryList } from "~/features/landing/components/AppMemoryList";
import { Reveal } from "~/features/landing/components/Reveal";
import { RingDiagram } from "~/features/landing/components/RingDiagram";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { EXAMPLE_PRICES } from "~/features/landing/demo-plan";
import { useFormat } from "~/features/i18n/use-t";

export function DensitySection() {
  const format = useFormat();
  return (
    <section
      aria-labelledby="density-heading"
      className="flex flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="density-heading" title="10 apps, one €7 server">
        <p>
          Small apps don't need a server each. Soroi Deploy runs every app in
          its own container with a memory and CPU limit, behind one shared web
          server that handles HTTPS. Each app gets its own Postgres database on
          the same server, and a folder that survives deploys.
        </p>
      </SectionIntro>
      <Reveal className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <RingDiagram />
        <div className="flex flex-col gap-5">
          <AppMemoryList />
          <p className="text-fg-subtle text-sm">
            Example price, small server with backups:{" "}
            <span className="text-fg font-mono">
              {format.money(EXAMPLE_PRICES.smallServerCents)}/mo
            </span>
            , excluding VAT.
          </p>
        </div>
      </Reveal>
    </section>
  );
}
