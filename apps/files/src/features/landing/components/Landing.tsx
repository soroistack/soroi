import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { EmptyFolder } from "~/features/landing/components/EmptyFolder";
import { FolderSheet } from "~/features/landing/components/FolderSheet";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LinkDemo } from "~/features/landing/components/LinkDemo";
import { OpenDemo } from "~/features/landing/components/OpenDemo";
import { VersionDemo } from "~/features/landing/components/VersionDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="files" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="why" className="trail-statement font-display font-medium">
          The carpenter needs the kitchen, not the rest of your life. A link
          does <TrailLink to="job">one job</TrailLink>
        </p>
        <TrailPage
          id="job"
          title="One job"
          sheet={FolderSheet}
          back={{ id: "why", label: "Up to The carpenter" }}
          side="left"
          text="A link can show a folder, or show it and take files in. Turn it off and it is gone for good. The next one gets a new address. Change it here, and be the carpenter below."
          next={
            <>
              What is inside opens right there, with{" "}
              <TrailLink to="open">nothing to download</TrailLink>
            </>
          }
        >
          <LinkDemo />
        </TrailPage>
        <TrailPage
          id="open"
          title="Nothing to download"
          sheet={FolderSheet}
          back={{ id: "job", label: "Up to One job" }}
          side="right"
          text="Images, PDFs, video, audio and text open in the browser, for you and for whoever has the link. Try it with a file of your own. It stays in this tab."
          next={
            <>
              And when a file changes, there is{" "}
              <TrailLink to="version">nothing to resend</TrailLink>
            </>
          }
        >
          <OpenDemo />
        </TrailPage>
        <TrailPage
          id="version"
          title="Nothing to resend"
          sheet={FolderSheet}
          back={{ id: "open", label: "Up to Nothing to download" }}
          side="left"
          text="Put a new version in the place of the old one. The name, the link and the people stay, so nobody builds from last week's plan."
          next={
            <>
              That was one folder. The others are in{" "}
              <TrailLink to="app">your files</TrailLink>
            </>
          }
        >
          <VersionDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="My files in Soroi Files: folders and files of the Tamm family and the storage in use"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your files
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Private until you share them, with a link or with people in your
              workspace. ⌘K finds any of them by name. A whole folder comes out
              as one zip, and what you delete waits 30 days in the trash. Your
              own AI agent can work with them over MCP. What is new is in{" "}
              <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={FolderSheet}
          back={{ id: "app", label: "Up to Your files" }}
          side="right"
          text="What is new in Files, latest first."
          next={
            <>
              One folder is left, and it is{" "}
              <TrailLink to="empty">yours to fill</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <EmptyFolder signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
