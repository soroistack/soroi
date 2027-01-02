import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { ArriveDemo } from "~/features/landing/components/ArriveDemo";
import { BusesDemo } from "~/features/landing/components/BusesDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { MapSheet } from "~/features/landing/components/MapSheet";
import { ModesDemo } from "~/features/landing/components/ModesDemo";
import { WhereToSheet } from "~/features/landing/components/WhereToSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  return (
    <TrailLanding
      app="map"
      domain={SOROI_DOMAIN}
      signInHref="/"
      signInLabel="Open the map"
    >
      <HeroDemo />
      <TrailSections>
        <p id="jam" className="trail-statement font-display font-medium">
          Nobody has to report a jam in Tallinn. The map hears it from{" "}
          <TrailLink to="buses">the buses</TrailLink>
        </p>
        <TrailPage
          id="buses"
          title="The buses"
          sheet={MapSheet}
          back={{ id: "jam", label: "Came via Pirita tee" }}
          side="left"
          text="City buses send their position all day. Where two of them crawl within 15 minutes, the street counts as slow. Hold some up and see where the route goes."
          next={
            <>
              Jams are for cars. The other two ways there are{" "}
              <TrailLink to="modes">by bike and on foot</TrailLink>
            </>
          }
        >
          <BusesDemo />
        </TrailPage>
        <TrailPage
          id="modes"
          title="By bike and on foot"
          sheet={MapSheet}
          back={{ id: "buses", label: "Came via The buses" }}
          side="right"
          text="Each has its own streets, its own time and its own turns. Switch, pick another route, or read the steps to Kumu."
          next={
            <>
              Some trips start from the other end, with{" "}
              <TrailLink to="arrive">the time you must be there</TrailLink>
            </>
          }
        >
          <ModesDemo />
        </TrailPage>
        <TrailPage
          id="arrive"
          title="Be there at six"
          sheet={MapSheet}
          back={{ id: "modes", label: "Came via By bike and on foot" }}
          side="left"
          text="Set when to arrive and see when to leave. With parking on, the car goes to a lot nearby and the walk from it counts too."
          next={
            <>
              All of this is one page, open to everyone:{" "}
              <TrailLink to="app">the map</TrailLink>
            </>
          }
        >
          <ArriveDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="Soroi Map with a car route from Kalamaja to the Tallinn Botanic Garden and its times"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              The map
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              No account needed. Sign in only to keep your home and work.
              Right-click a spot for its address. Every place and route has its
              own link to send. Search and routes work abroad too, without the
              jams. You can also ask the way from{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="Came via The map" side="left" sheet={MapSheet} />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={MapSheet}
          back={{ id: "mcp", label: "Came via Your AI agent" }}
          side="right"
          text="What is new in Map, latest first."
          next={
            <>
              The next trip is yours.{" "}
              <TrailLink to="where">Where to?</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <WhereToSheet />
      </TrailSections>
    </TrailLanding>
  );
}
