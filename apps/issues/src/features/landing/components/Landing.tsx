import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { CommitDemo } from "~/features/landing/components/CommitDemo";
import { DemoWorkspace } from "~/features/landing/components/DemoWorkspace";
import { DragDemo } from "~/features/landing/components/DragDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { HistoryDemo } from "~/features/landing/components/HistoryDemo";
import { IssueSheet } from "~/features/landing/components/IssueSheet";
import { NewIssueSheet } from "~/features/landing/components/NewIssueSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <DemoWorkspace>
      <TrailLanding app="issues" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p id="friday" className="trail-statement font-display font-medium">
            On Friday someone asks what happened to it. The answer is in{" "}
            <TrailLink to="issue">the issue</TrailLink>
          </p>
          <TrailPage
            id="issue"
            title="The issue"
            sheet={IssueSheet}
            back={{ id: "friday", label: "Moved from Friday" }}
            side="left"
            text="It keeps who changed what, and when, with the comments in between. Change the status or the person here and see."
            next={
              <>
                When the fix is code, the issue collects the{" "}
                <TrailLink to="commits">commits</TrailLink>
              </>
            }
          >
            <HistoryDemo />
          </TrailPage>
          <TrailPage
            id="commits"
            title="Commits"
            sheet={IssueSheet}
            back={{ id: "issue", label: "Moved from The issue" }}
            side="right"
            text="Put the issue id in the message and push to GitHub or Soroi Git. The commit shows on the issue, with its branch."
            next={
              <>
                A commit never moves a card. That stays{" "}
                <TrailLink to="try">up to you</TrailLink>
              </>
            }
          >
            <CommitDemo />
          </TrailPage>
          <TrailPage
            id="try"
            title="Up to you"
            sheet={IssueSheet}
            back={{ id: "commits", label: "Moved from Commits" }}
            side="left"
            text="Drag a card, on a phone after a short hold. Or click one and press Alt with an arrow key. Everyone's board follows at once."
            next={
              <>
                Put all the work next to each other and you have{" "}
                <TrailLink to="app">your board</TrailLink>
              </>
            }
          >
            <DragDemo />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="A Soroi Issues board with the columns Todo, In Progress, In Review and Done"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your board
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                See the whole workspace, one team, or only your own issues.
                Press / to search. What is done clears away after two weeks. Not
                every card needs a person. Some go to{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <TrailAgent
            back="Moved from Your board"
            side="left"
            sheet={IssueSheet}
          />
          <TrailPage
            id="changes"
            title="Changes"
            sheet={IssueSheet}
            back={{ id: "mcp", label: "Moved from Your AI agent" }}
            side="right"
            text="What is new in Issues, latest first."
            next={
              <>
                The next thing to do is yours, in a{" "}
                <TrailLink to="new">new issue</TrailLink>
              </>
            }
          >
            <TrailChanges />
          </TrailPage>
          <NewIssueSheet signInHref={signInHref} />
        </TrailSections>
      </TrailLanding>
    </DemoWorkspace>
  );
}
