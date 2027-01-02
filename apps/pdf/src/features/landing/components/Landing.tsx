import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { FillDemo } from "~/features/landing/components/FillDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LastPage } from "~/features/landing/components/LastPage";
import { PagesDemo } from "~/features/landing/components/PagesDemo";
import { PageSheet } from "~/features/landing/components/PageSheet";
import { SearchDemo } from "~/features/landing/components/SearchDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="pdf" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="print" className="trail-statement font-display font-medium">
          Print it, fill it in, scan it, send it. Or just{" "}
          <TrailLink to="fill">fill it in</TrailLink>
        </p>
        <TrailPage
          id="fill"
          title="Fill it in"
          sheet={PageSheet}
          back={{ id: "print", label: "Page before: Print it" }}
          side="left"
          text="Name the cat, tick what is true and draw it with the mouse or a finger. The download is a real PDF, and your own browser makes it."
          next={
            <>
              May the cat stay in the flat? See{" "}
              <TrailLink to="lease">the lease</TrailLink>
            </>
          }
        >
          <FillDemo />
        </TrailPage>
        <TrailPage
          id="lease"
          title="The lease"
          sheet={PageSheet}
          back={{ id: "fill", label: "Page before: Fill it in" }}
          side="right"
          text="Five pages, and you need one line. Type a word and pick a match. Look for the deposit, the sauna or the cat."
          next={
            <>
              A copy went through the scanner, in a hurry. Look at{" "}
              <TrailLink to="pages">the pages</TrailLink>
            </>
          }
        >
          <SearchDemo />
        </TrailPage>
        <TrailPage
          id="pages"
          title="The pages"
          sheet={PageSheet}
          back={{ id: "lease", label: "Page before: The lease" }}
          side="left"
          text="Pick a page, then turn it or take it out. With a mouse you can also drag the pages into another order."
          next={
            <>
              Upright and complete, it goes in with{" "}
              <TrailLink to="app">your PDFs</TrailLink>
            </>
          }
        >
          <PagesDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="A lease in Soroi PDF with page thumbnails on the left, a highlighted paragraph and a note"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your PDFs
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Everyone in the workspace opens the same files. Add a note, join
              two PDFs, split a few pages out, or print after all. There is also
              an app for Linux and macOS that needs no account. Long form? Give
              it to <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Page before: Your PDFs"
          side="left"
          sheet={PageSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={PageSheet}
          back={{ id: "mcp", label: "Page before: Your AI agent" }}
          side="right"
          text="What is new in PDF, latest first."
          next={
            <>
              One page left, <TrailLink to="last">the last one</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <LastPage signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
