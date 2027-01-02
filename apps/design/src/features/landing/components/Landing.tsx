import type { ComponentProps } from "react";
import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { AgentDemo } from "~/features/landing/components/AgentDemo";
import { AroundDemo } from "~/features/landing/components/AroundDemo";
import { EmptyBoard } from "~/features/landing/components/EmptyBoard";
import { FrameSheet } from "~/features/landing/components/FrameSheet";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { PointDemo } from "~/features/landing/components/PointDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const named =
  (name: string) =>
  (props: Omit<ComponentProps<typeof FrameSheet>, "name">) => (
    <FrameSheet name={name} {...props} />
  );
const AroundFrame = named("Look around");
const PointFrame = named("Point at it");
const AgentFrame = named("Tell your agent");
const AnyAppFrame = named("Your AI agent");
const ChangesFrame = named("Changes");

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="design" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="alone" className="trail-statement font-display font-medium">
          One screen always looks fine. You see what is off when you{" "}
          <TrailLink to="around">look around</TrailLink>
        </p>
        <TrailPage
          id="around"
          title="Look around"
          sheet={AroundFrame}
          back={{ id: "alone", label: "Next to One screen" }}
          side="left"
          text="Drag the board, zoom with the buttons, and double-click a screen to open it. Its buttons work. The arrow keys go from screen to screen."
          next={
            <>
              Found something? Nobody has to describe where it is. Just{" "}
              <TrailLink to="point">point at it</TrailLink>
            </>
          }
        >
          <AroundDemo />
        </TrailPage>
        <TrailPage
          id="point"
          title="Point at it"
          sheet={PointFrame}
          back={{ id: "around", label: "Next to Look around" }}
          side="right"
          text="Everyone with the board open sees where the others point. Move over your window and look at Jaan's. A view link lets people in without an account."
          next={
            <>
              When you agree on what to change,{" "}
              <TrailLink to="agent">tell your agent</TrailLink>
            </>
          }
        >
          <PointDemo />
        </TrailPage>
        <TrailPage
          id="agent"
          title="Tell your agent"
          sheet={AgentFrame}
          back={{ id: "point", label: "Next to Point at it" }}
          side="left"
          text="It works on your computer, in React and Tailwind, and pushes when it is done. The screens share their buttons, colours and fonts, so one sentence changes all of them. Pick one."
          next={
            <>
              The push shows up at once for everyone who looks at{" "}
              <TrailLink to="app">the board</TrailLink>
            </>
          }
        >
          <AgentDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="A Soroi Design board with the desktop and phone screens of a juice farm's site, and the cursors of people who look at it"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              The board
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Up to 24 screens, in rows by section. Give a friend with a Soroi
              account an edit link, and their agent can push to the same board.
              Turn a link off and it stops working, also for the people who came
              in with it. The one who draws it all is{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="Next to The board" side="left" sheet={AnyAppFrame} />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={ChangesFrame}
          back={{ id: "mcp", label: "Next to Your AI agent" }}
          side="right"
          text="What is new in Design, latest first."
          next={
            <>
              The next one starts as{" "}
              <TrailLink to="empty">an empty board</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <EmptyBoard signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
