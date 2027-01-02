import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { ApprovalDemo } from "~/features/landing/components/ApprovalDemo";
import { BoostDemo } from "~/features/landing/components/BoostDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { MonthDemo } from "~/features/landing/components/MonthDemo";
import { PanelSheet } from "~/features/landing/components/PanelSheet";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="ads" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="shop" className="trail-statement font-display font-medium">
          The bike shop pays Google and Meta, and wants to know what April costs
          in total. Ads adds it up into{" "}
          <TrailLink to="month">one month</TrailLink>
        </p>
        <TrailPage
          id="month"
          title="One month"
          sheet={PanelSheet}
          back={{ id: "shop", label: "From: the bike shop" }}
          side="left"
          text="Set a budget for the month. Ads shows what is spent, and the most the month can still cost with today's daily budgets."
          next={
            <>
              For a busy weekend, put some money behind{" "}
              <TrailLink to="boost">a post</TrailLink>
            </>
          }
        >
          <MonthDemo />
        </TrailPage>
        <TrailPage
          id="boost"
          title="Boost a post"
          sheet={PanelSheet}
          back={{ id: "month", label: "From: One month" }}
          side="right"
          text="Pick a Facebook or Instagram post, a daily budget and the days. You see the full price before it starts."
          next={
            <>
              What the boost costs counts in{" "}
              <TrailLink to="app">the same month</TrailLink>
            </>
          }
        >
          <BoostDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The first page of Soroi Ads: what January has cost on Google and Meta, and the changes an agent asks for"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              The same month
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              The first page shows what the month costs and which changes wait
              for you. Below them is every campaign, with its bookings, leads or
              sales and the price of one. To find the campaign that wastes
              money, ask <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="From: The same month" side="left" sheet={PanelSheet}>
          <ApprovalDemo />
        </TrailAgent>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={PanelSheet}
          back={{ id: "mcp", label: "From: Your AI agent" }}
          side="right"
          text="What is new in Ads, latest first."
          next={
            <>
              See your own campaigns here:{" "}
              <TrailLink to="start">connect Google Ads</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <StartSheet signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
