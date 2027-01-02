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
import { EndpointDemo } from "~/features/landing/components/EndpointDemo";
import { GuideDemo } from "~/features/landing/components/GuideDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { OwnSiteDemo } from "~/features/landing/components/OwnSiteDemo";
import { PublicDemo } from "~/features/landing/components/PublicDemo";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { TabSheet } from "~/features/landing/components/TabSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="apis" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="change" className="trail-statement font-display font-medium">
          A route changes, and the docs are wrong the same day. Unless whoever
          changed it also <TrailLink to="agent">writes it down</TrailLink>
        </p>
        <TrailPage
          id="agent"
          title="Written with the code"
          sheet={TabSheet}
          back={{ id: "change", label: "From: a route changes" }}
          side="left"
          text="Your agent already has the code open. Ask it to update the docs in the same go, and it saves only what changed, over MCP. Soroi APIs has no AI of its own."
          next={
            <>
              Everybody else reads{" "}
              <TrailLink to="endpoint">one page per endpoint</TrailLink>
            </>
          }
        >
          <AgentDemo />
        </TrailPage>
        <TrailPage
          id="endpoint"
          title="One page per endpoint"
          sheet={TabSheet}
          back={{ id: "agent", label: "From: Written with the code" }}
          side="right"
          text="What to send, what comes back and a curl command to copy. Pick an endpoint and look around."
          next={
            <>
              Most jobs take more than one call, so there are{" "}
              <TrailLink to="guides">guides</TrailLink>
            </>
          }
        >
          <EndpointDemo />
        </TrailPage>
        <TrailPage
          id="guides"
          title="Guides"
          sheet={TabSheet}
          back={{ id: "endpoint", label: "From: One page per endpoint" }}
          side="left"
          text="A guide shows the calls in their order, with the value to keep from each answer. It reads the same examples as the endpoints, so the two never disagree."
          next={
            <>
              Customers can read all this too, but{" "}
              <TrailLink to="public">only what you pick</TrailLink>
            </>
          }
        >
          <GuideDemo />
        </TrailPage>
        <TrailPage
          id="public"
          title="Only what you pick"
          sheet={TabSheet}
          back={{ id: "guides", label: "From: Guides" }}
          side="right"
          text="The public page is off until you publish it, and you see a preview first. Untick an endpoint and watch the page. Test cases, links to the code and internal steps never go out."
          next={
            <>
              The docs can also live{" "}
              <TrailLink to="own-site">on your own site</TrailLink>
            </>
          }
        >
          <PublicDemo />
        </TrailPage>
        <TrailPage
          id="own-site"
          title="On your own site"
          sheet={TabSheet}
          back={{ id: "public", label: "From: Only what you pick" }}
          side="left"
          text="Install a package and your app gets its own docs page, at your own address. It reads the routes, rules, types and errors from your code. It is free, needs no Soroi account and sends nothing out of your app. Only you see the page until you open it to others."
          next={
            <>
              With a workspace, your team gets{" "}
              <TrailLink to="app">the whole picture</TrailLink>
            </>
          }
        >
          <OwnSiteDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="An endpoint in Soroi APIs with its body fields, a curl command and an example answer"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              The whole picture
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Inside the workspace every endpoint also has its test cases, the
              line in the code and every server from local to live. New
              teammates get it with their login. The docs write themselves with{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="From: The whole picture"
          side="right"
          sheet={TabSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={TabSheet}
          back={{ id: "mcp", label: "From: Your AI agent" }}
          side="left"
          text="What is new in APIs, latest first."
          next={
            <>
              All that is missing is <TrailLink to="start">your API</TrailLink>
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
