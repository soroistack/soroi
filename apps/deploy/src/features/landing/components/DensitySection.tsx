import { formatCents } from "~/features/billing/format-money";
import { AppMemoryList } from "~/features/landing/components/AppMemoryList";
import { OrbitDiagram } from "~/features/landing/components/OrbitDiagram";
import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { EXAMPLE_PRICES } from "~/features/landing/demo-plan";

export function DensitySection() {
  return (
    <section
      aria-labelledby="density-heading"
      className="flex flex-col gap-12 py-20 sm:py-28"
    >
      <SectionIntro id="density-heading" title="10 apps, one €7 server">
        <p>
          Small apps don't need a server each. Dokkr runs every app in its own
          container with a memory and CPU limit, behind one shared web server
          that handles HTTPS. Each app gets its own Postgres database on the
          same server, and a folder that survives deploys.
        </p>
      </SectionIntro>
      <Reveal className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <OrbitDiagram />
        <div className="flex flex-col gap-5">
          <AppMemoryList />
          <p className="text-fg-subtle text-sm">
            Example price, small server with backups:{" "}
            <span className="text-fg font-mono">
              {formatCents(EXAMPLE_PRICES.smallServerCents)}/mo
            </span>
            , excluding VAT. Hetzner bills you.
          </p>
        </div>
      </Reveal>
    </section>
  );
}
