import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { ArtboardSheet } from "~/features/landing/components/ArtboardSheet";
import { DemoPost } from "~/features/landing/components/DemoPost";
import { EmptyCanvas } from "~/features/landing/components/EmptyCanvas";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LookDemo } from "~/features/landing/components/LookDemo";
import { PickDemo } from "~/features/landing/components/PickDemo";
import { SnapDemo } from "~/features/landing/components/SnapDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="posts" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="measure" className="trail-statement font-display font-medium">
          Nobody measures a bun. Move things by eye and they fall{" "}
          <TrailLink to="place">into place</TrailLink>
        </p>
        <TrailPage
          id="place"
          title="Into place"
          sheet={ArtboardSheet}
          back={{ id: "measure", label: "Step back to the bun" }}
          side="left"
          text="The lid is off. Drag it back and it finds the middle by itself. Edges, centres and equal gaps all pull. Click a gap to type its size, or double-click the words to change them."
          next={
            <>
              The colours and the fonts are not set here. They come from{" "}
              <TrailLink to="look">the house look</TrailLink>
            </>
          }
        >
          <SnapDemo />
        </TrailPage>
        <TrailPage
          id="look"
          title="The house look"
          sheet={ArtboardSheet}
          back={{ id: "place", label: "Step back to Into place" }}
          side="right"
          text="A design language keeps your brand's colours, fonts, corners and footer. Change one here and every post that uses it follows."
          next={
            <>
              Your own AI agent reads it too. Ask it for a first round and{" "}
              <TrailLink to="pick">take your pick</TrailLink>
            </>
          }
        >
          <LookDemo />
        </TrailPage>
        <TrailPage
          id="pick"
          title="Take your pick"
          sheet={ArtboardSheet}
          back={{ id: "look", label: "Step back to The house look" }}
          side="left"
          text="Your agent adds designs and copies over MCP, and you choose. Every copy fits every design, so pick one of each. Or start from a blank canvas and ask nobody."
          next={
            <>
              Picked means ready. It waits with the others in{" "}
              <TrailLink to="app">your posts</TrailLink>
            </>
          }
        >
          <DemoPost>
            <PickDemo />
          </DemoPost>
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The posts of a bakery in Soroi Posts, each with its picked design"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your posts
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              The whole workspace sees and edits them. Every size lays itself
              out, and you can move things in any one of them. Undo still works
              tomorrow, on your agent's changes too. Each channel gets its own
              tracked link. What is new is under{" "}
              <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={ArtboardSheet}
          back={{ id: "app", label: "Step back to Your posts" }}
          side="right"
          text="What is new in Posts, latest first."
          next={
            <>
              One canvas is still empty, and it is{" "}
              <TrailLink to="yours">yours</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <EmptyCanvas signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
