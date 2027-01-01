import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { FirstPage } from "~/features/landing/components/FirstPage";
import { FitDemo } from "~/features/landing/components/FitDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { ImportDemo } from "~/features/landing/components/ImportDemo";
import { PaperSheet } from "~/features/landing/components/PaperSheet";
import { PrintedOffer } from "~/features/landing/components/PrintedOffer";
import { SendDemo } from "~/features/landing/components/SendDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <>
      <TrailLanding app="docs" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p id="word" className="trail-statement font-display font-medium">
            Someone sends you a Word file. Just{" "}
            <TrailLink to="open">open it</TrailLink>
          </p>
          <TrailPage
            id="open"
            title="Open it"
            sheet={PaperSheet}
            back={{ id: "word", label: "Continued from Word file" }}
            side="left"
            text="Headings, tables, lists, images and page breaks come along. Open the lease that Rasmus sent, or drop in a .docx of your own. It stays in your browser."
            next={
              <>
                Change what you need, then{" "}
                <TrailLink to="send">send it</TrailLink>
              </>
            }
          >
            <ImportDemo />
          </TrailPage>
          <TrailPage
            id="send"
            title="Send it"
            sheet={PaperSheet}
            back={{ id: "open", label: "Continued from Open it" }}
            side="right"
            text="Take the offer from the top of this page as a Word file or a PDF. Or send a link that opens without an account. Turn the link off and see what Kertu gets."
            next={
              <>
                Some things go on a wall. A notice has to{" "}
                <TrailLink to="fit">fit on one</TrailLink> page
              </>
            }
          >
            <SendDemo />
          </TrailPage>
          <TrailPage
            id="fit"
            title="Fit on one"
            sheet={PaperSheet}
            back={{ id: "send", label: "Continued from Send it" }}
            side="left"
            text="This notice is too long for the wall. Pick a smaller size, or click into it and cut a rule. The pages follow every letter."
            next={
              <>
                When it looks right here, it looks right on paper. It stays with{" "}
                <TrailLink to="app">your documents</TrailLink>
              </>
            }
          >
            <FitDemo />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="A house guide in Soroi Docs with a heading, a drawn map and a table, and the toolbar above the page"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your documents
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                Everyone in your workspace can open and edit them, and every
                change saves itself. On a phone the pages turn into one long
                sheet. The app for Linux and macOS keeps them on your computer
                and needs no account. The next one can come from{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <TrailAgent
            back="Continued from Your documents"
            side="left"
            sheet={PaperSheet}
          />
          <TrailPage
            id="changes"
            title="Changes"
            sheet={PaperSheet}
            back={{ id: "mcp", label: "Continued from Your AI agent" }}
            side="right"
            text="What is new in Docs, latest first."
            next={
              <>
                And here is your <TrailLink to="first">page one</TrailLink>
              </>
            }
          >
            <TrailChanges />
          </TrailPage>
          <FirstPage signInHref={signInHref} />
        </TrailSections>
      </TrailLanding>
      <PrintedOffer />
    </>
  );
}
