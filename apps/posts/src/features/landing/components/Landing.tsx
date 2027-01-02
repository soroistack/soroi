import {
  TrailAgent,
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
import { SizesDemo } from "~/features/landing/components/SizesDemo";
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
        <p id="ask" className="trail-statement font-display font-medium">
          Tell your agent what the post is about. It makes a few designs, and
          you <TrailLink to="pick">take your pick</TrailLink>
        </p>
        <TrailPage
          id="pick"
          title="Take your pick"
          sheet={ArtboardSheet}
          back={{ id: "ask", label: "Step back to the agent" }}
          side="left"
          text="Copy the prompt into your own AI agent, like Claude Code. It adds designs and texts to your post over MCP, and you choose. Every text fits every design, so pick one of each. Or start from a blank canvas and do it all yourself."
          next={
            <>
              Is something not right? Open the design and move it{" "}
              <TrailLink to="place">into place</TrailLink>
            </>
          }
        >
          <DemoPost>
            <PickDemo />
          </DemoPost>
        </TrailPage>
        <TrailPage
          id="place"
          title="Into place"
          sheet={ArtboardSheet}
          back={{ id: "pick", label: "Step back to Take your pick" }}
          side="right"
          text="The lid is off. Drag it back and it finds the middle by itself. Edges, centres and equal gaps all pull. Click a gap to type its size, or double-click the words to change them."
          next={
            <>
              You do not set the colours and the fonts for every post. They come
              from <TrailLink to="look">the house look</TrailLink>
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
          side="left"
          text="A design language keeps your brand's colours, fonts, corners and footer. Your agent reads it too. Change something here and every post that uses it follows."
          next={
            <>
              The design is ready. Now you need it in{" "}
              <TrailLink to="sizes">every size</TrailLink>
            </>
          }
        >
          <LookDemo />
        </TrailPage>
        <TrailPage
          id="sizes"
          title="Every size"
          sheet={ArtboardSheet}
          back={{ id: "look", label: "Step back to The house look" }}
          side="right"
          text="One design gives you ten sizes. Each one lays itself out, and in the app you can move things in any of them. Change the headline here and all ten follow. Then download the zip, with a folder for each channel."
          next={
            <>
              When you need it again, the post is still in{" "}
              <TrailLink to="app">your posts</TrailLink>
            </>
          }
        >
          <SizesDemo />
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
              Everyone in the workspace sees and edits them. Undo still works
              tomorrow, on your agent's changes too. Each channel gets its own
              tracked link. The designs come from{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Step back to Your posts"
          side="right"
          sheet={ArtboardSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={ArtboardSheet}
          back={{ id: "mcp", label: "Step back to Your AI agent" }}
          side="left"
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
