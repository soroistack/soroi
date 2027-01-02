import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { ChangesDemo } from "~/features/landing/components/ChangesDemo";
import { FindDemo } from "~/features/landing/components/FindDemo";
import { FirstPush } from "~/features/landing/components/FirstPush";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LaneSheet } from "~/features/landing/components/LaneSheet";
import { MergeDemo } from "~/features/landing/components/MergeDemo";
import { PipelineDemo } from "~/features/landing/components/PipelineDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing({
  signInHref,
  sshExample,
}: {
  signInHref: string;
  sshExample: string;
}) {
  return (
    <TrailLanding app="git" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="branch" className="trail-statement font-display font-medium">
          The code works on your laptop. Before it goes live, let somebody read{" "}
          <TrailLink to="review">the changes</TrailLink>
        </p>
        <TrailPage
          id="review"
          title="The changes"
          sheet={LaneSheet}
          back={{ id: "branch", label: "Parent: your branch" }}
          side="left"
          text="Open a merge request, and the others see every line you changed. They answer right under it. Point at a line, press the plus and write what you think."
          next={
            <>
              People read the code. To run it, Git starts{" "}
              <TrailLink to="tests">the tests</TrailLink>
            </>
          }
        >
          <ChangesDemo />
        </TrailPage>
        <TrailPage
          id="tests"
          title="The tests"
          sheet={LaneSheet}
          back={{ id: "review", label: "Parent: The changes" }}
          side="right"
          text="One file in the repository says what to run, in the style of GitLab CI. Every push runs it on your own runner, and the result shows on the merge request. Or call the CI you already have with a webhook. Push both and see."
          next={
            <>
              All green? Then <TrailLink to="merge">merge it</TrailLink>
            </>
          }
        >
          <PipelineDemo />
        </TrailPage>
        <TrailPage
          id="merge"
          title="Merge it"
          sheet={LaneSheet}
          back={{ id: "tests", label: "Parent: The tests" }}
          side="left"
          text="Git tells you about conflicts before you press anything. Merge the branch with all its commits, or squash them into one. The graph shows what main looks like after."
          next={
            <>
              A year later you look for that line. Press{" "}
              <TrailLink to="find">one key</TrailLink>
            </>
          }
        >
          <MergeDemo />
        </TrailPage>
        <TrailPage
          id="find"
          title="One key"
          sheet={LaneSheet}
          back={{ id: "merge", label: "Parent: Merge it" }}
          side="right"
          text="⌘K finds a repository, a file, a branch, a merge request, a setting or a line of code. Type a few letters of it."
          next={
            <>
              Everything you pushed is in{" "}
              <TrailLink to="app">your repository</TrailLink>
            </>
          }
        >
          <FindDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="A repository in Soroi Git with its branches, files and README"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your repository
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Files, commits, tags, blame and the README. Push over SSH or
              HTTPS. Copy a repository from GitHub once, or keep it in sync.
              Merge requests can also come from{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Parent: Your repository"
          side="left"
          sheet={LaneSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={LaneSheet}
          back={{ id: "mcp", label: "Parent: Your AI agent" }}
          side="right"
          text="What is new in Git, latest first."
          next={
            <>
              The next commit can be{" "}
              <TrailLink to="first">your first push</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <FirstPush sshExample={sshExample} signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
