import {
  TrailAgent,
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
          One file is on your laptop, another is in an old e-mail. Put them all
          here and <TrailLink to="open">open them</TrailLink> anywhere
        </p>
        <TrailPage
          id="open"
          title="Open them"
          sheet={FolderSheet}
          back={{ id: "why", label: "Up to In one place" }}
          side="left"
          text="Images, PDFs, video, audio and text open in the browser, on a phone too. There is nothing to download first. Try it with a file of your own. It stays in this tab."
          next={
            <>
              The carpenter needs the plan and the measurements too. Send the
              folder with <TrailLink to="link">one link</TrailLink>
            </>
          }
        >
          <OpenDemo />
        </TrailPage>
        <TrailPage
          id="link"
          title="One link"
          sheet={FolderSheet}
          back={{ id: "open", label: "Up to Open them" }}
          side="right"
          text="It opens this folder and none of your other files, without an account. You choose if the carpenter can only look, or add files too. When the kitchen is done, turn the link off and it stops working. Change the setting here and see what the carpenter gets."
          next={
            <>
              And when a file changes, there is{" "}
              <TrailLink to="version">nothing to resend</TrailLink>
            </>
          }
        >
          <LinkDemo />
        </TrailPage>
        <TrailPage
          id="version"
          title="Nothing to resend"
          sheet={FolderSheet}
          back={{ id: "link", label: "Up to One link" }}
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
              as one zip, and what you delete waits 30 days in the trash. The
              sorting you can leave to{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="Up to Your files" side="left" sheet={FolderSheet} />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={FolderSheet}
          back={{ id: "mcp", label: "Up to Your AI agent" }}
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
