import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { accountLoginUrl } from "~/features/accounts/account-links";
import { AreaSheet } from "~/features/landing/components/AreaSheet";
import { FirstVisitorSheet } from "~/features/landing/components/FirstVisitorSheet";
import { GrowthDemo } from "~/features/landing/components/GrowthDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { SourcesDemo } from "~/features/landing/components/SourcesDemo";
import { VisitDemo } from "~/features/landing/components/VisitDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="analytics" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="jaan" className="trail-statement font-display font-medium">
          Jaan says it was his post. Now you can check{" "}
          <TrailLink to="sources">who sent them</TrailLink>
        </p>
        <TrailPage
          id="sources"
          title="Who sent them"
          sheet={AreaSheet}
          back={{ id: "jaan", label: "Source: Jaan" }}
          side="left"
          text="Put a name after utm_source in the link you share, and its visitors are listed under that name. Without one, you see the site they came from. Change the link and open it."
          next={
            <>
              A post like that shows on any chart. Slow growth hides among{" "}
              <TrailLink to="small">the small ones</TrailLink>
            </>
          }
        >
          <SourcesDemo />
        </TrailPage>
        <TrailPage
          id="small"
          title="The small ones"
          sheet={AreaSheet}
          back={{ id: "sources", label: "Source: Who sent them" }}
          side="right"
          text="Next to a café, a site with ten visitors a day lies flat on the floor. Press Growth and every site is measured against its own average. One of the six has doubled."
          next={
            <>
              All of it is counted from very little. This is what stays of{" "}
              <TrailLink to="visit">a visit</TrailLink>
            </>
          }
        >
          <GrowthDemo />
        </TrailPage>
        <TrailPage
          id="visit"
          title="A visit"
          sheet={AreaSheet}
          back={{ id: "small", label: "Source: The small ones" }}
          side="left"
          text="Here is yours, to this page. The visitor id tells two people apart for one day. Tomorrow the same person gets a new one, and the two cannot be linked."
          next={
            <>
              Many small rows like this, from every site, make{" "}
              <TrailLink to="app">your overview</TrailLink>
            </>
          }
        >
          <VisitDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The Soroi Analytics overview: visitors today and this week, and every site as a line on one chart"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your overview
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Sort the sites by visitors, change or name, and group them with
              tags. Each site needs one script tag of less than 2 KB. Or just
              ask <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Source: Your overview"
          side="left"
          sheet={AreaSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={AreaSheet}
          back={{ id: "mcp", label: "Source: Your AI agent" }}
          side="right"
          text="What is new in Analytics, latest first."
          next={
            <>
              The next line on the chart is yours. It begins with{" "}
              <TrailLink to="first">one visitor</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <FirstVisitorSheet signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
