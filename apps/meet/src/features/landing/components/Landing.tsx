import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { FirstInSheet } from "~/features/landing/components/FirstInSheet";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { JoinDemo } from "~/features/landing/components/JoinDemo";
import { PersonTag } from "~/features/landing/components/PersonTag";
import { PlanDemo } from "~/features/landing/components/PlanDemo";
import { ShareDemo } from "~/features/landing/components/ShareDemo";
import { TileSheet } from "~/features/landing/components/TileSheet";
import { jaan, mari, toomas } from "~/features/landing/demo-call";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="meet" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="builder" className="trail-statement font-display font-medium">
          Toomas builds saunas and has no account here. All the link wants from
          him is <TrailLink to="name">a name</TrailLink>
        </p>
        <TrailPage
          id="name"
          title="A name"
          sheet={TileSheet}
          back={{ id: "builder", label: "Joined from the link" }}
          side="left"
          text="He sees himself first and can turn the camera or the microphone off. There is nothing to install. Type your own name and go in."
          next={
            <>
              They are all in, so Jaan shows them{" "}
              <TrailLink to="plan">the plan</TrailLink>
            </>
          }
        >
          <JoinDemo />
          <PersonTag name={toomas.name} guest />
        </TrailPage>
        <TrailPage
          id="plan"
          title="The plan"
          sheet={TileSheet}
          back={{ id: "name", label: "Joined from A name" }}
          side="right"
          text="From a computer you can share a window or the whole screen. It fills the call for everyone, and the faces move to the side. Stop it and they come back."
          next={
            <>
              Nobody agrees on the roof. They talk again{" "}
              <TrailLink to="sunday">on Sunday</TrailLink>
            </>
          }
        >
          <ShareDemo />
          <PersonTag name={jaan.name} sharing />
        </TrailPage>
        <TrailPage
          id="sunday"
          title="On Sunday"
          sheet={TileSheet}
          back={{ id: "plan", label: "Joined from The plan" }}
          side="left"
          text="A planned meeting has its link at once, and the link works before and after too. Calendar puts it in Soroi Calendar as an event with a Join button."
          next={
            <>
              Until then it waits with{" "}
              <TrailLink to="app">your meetings</TrailLink>
            </>
          }
        >
          <PlanDemo />
          <PersonTag name={mari.name} you />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The meetings of the Tamm family in Soroi Meet: planned ones first, then the ones used before"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your meetings
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Planned ones come first, and a meeting with people in it says how
              many. Every meeting keeps its link, so one link can do for every
              Sunday. The link can also come from{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Joined from Your meetings"
          side="left"
          sheet={TileSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={TileSheet}
          back={{ id: "mcp", label: "Joined from Your AI agent" }}
          side="right"
          text="What is new in Meet, latest first."
          next={
            <>
              One more call is about to start, and it is{" "}
              <TrailLink to="first">yours</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <FirstInSheet signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
