import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { KindsDemo } from "~/features/landing/components/KindsDemo";
import { LinkDemo } from "~/features/landing/components/LinkDemo";
import { NumberDemo } from "~/features/landing/components/NumberDemo";
import { PresentDemo } from "~/features/landing/components/PresentDemo";
import { SlideFrame } from "~/features/landing/components/SlideFrame";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="slides" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="font" className="trail-statement font-display font-medium">
          Nobody will remember the font. They will remember{" "}
          <TrailLink to="number">the number</TrailLink>
        </p>
        <TrailPage
          id="number"
          title="The number"
          sheet={SlideFrame}
          back={{ id: "font", label: "Back to the font" }}
          side="left"
          text="One label and one value on each line. Pick the one that matters and it takes the colour. The rest stays grey. Put your own numbers in."
          next={
            <>
              The same words can also stand as{" "}
              <TrailLink to="kinds">another kind</TrailLink>
            </>
          }
        >
          <NumberDemo />
        </TrailPage>
        <TrailPage
          id="kinds"
          title="Another kind"
          sheet={SlideFrame}
          back={{ id: "number", label: "Back to The number" }}
          side="right"
          text="There are twelve kinds of slides, and each one knows where its words go. Nothing to drag, nothing to line up. The whole deck shares one look."
          next={
            <>
              Put a few in a row and start{" "}
              <TrailLink to="presenting">presenting</TrailLink>
            </>
          }
        >
          <KindsDemo />
        </TrailPage>
        <TrailPage
          id="presenting"
          title="Presenting"
          sheet={SlideFrame}
          back={{ id: "kinds", label: "Back to Another kind" }}
          side="left"
          text="Press the arrow keys, click or swipe. Words that are on both slides move to their new place. Your notes, the next slide and a timer open in a window of their own."
          next={
            <>
              For everyone who could not come, there is{" "}
              <TrailLink to="link">a link</TrailLink>
            </>
          }
        >
          <PresentDemo />
        </TrailPage>
        <TrailPage
          id="link"
          title="A link"
          sheet={SlideFrame}
          back={{ id: "presenting", label: "Back to Presenting" }}
          side="right"
          text="Anyone with the link steps through the deck in the browser. Your notes stay with you. To send it or print it, save a PDF with one slide on each page."
          next={
            <>
              All of it is made in one place,{" "}
              <TrailLink to="app">your deck</TrailLink>
            </>
          }
        >
          <LinkDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="A deck in Soroi Slides: the slides on the left, a bar chart in the middle and its fields on the right"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your deck
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              The slides on the left, the words of the open one on the right.
              Everyone in the workspace can edit it. Your own AI agent can write
              a deck too, over MCP, and Slides checks every slide it makes. What
              is new is under <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={SlideFrame}
          back={{ id: "app", label: "Back to Your deck" }}
          side="right"
          text="What is new in Slides, latest first."
          next={
            <>
              Your own deck starts with{" "}
              <TrailLink to="title">a title</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <section
          id="title"
          data-sheet="title"
          className="mx-auto w-full max-w-4xl"
        >
          <SlideFrame className="slides-cover flex flex-col justify-end gap-12 px-6 pt-20 pb-6 sm:px-14 sm:pb-12">
            <h2 className="trail-title font-display font-semibold">
              <span className="trail-caret trail-blink" />
              Title of the talk
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="text-fg-muted text-lg">Your name</span>
              <a
                href={signInHref}
                className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
              >
                Sign in
              </a>
            </div>
          </SlideFrame>
        </section>
      </TrailSections>
    </TrailLanding>
  );
}
