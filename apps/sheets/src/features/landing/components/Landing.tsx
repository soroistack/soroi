import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { CellSheet } from "~/features/landing/components/CellSheet";
import { EmptySheet } from "~/features/landing/components/EmptySheet";
import { FileDemo } from "~/features/landing/components/FileDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LinkDemo } from "~/features/landing/components/LinkDemo";
import { SettleDemo } from "~/features/landing/components/SettleDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="sheets" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="trip" className="trail-statement font-display font-medium">
          Four days, two families, and nobody remembers{" "}
          <TrailLink to="paid">who paid</TrailLink>
        </p>
        <TrailPage
          id="paid"
          title="Who paid"
          sheet={CellSheet}
          back={{ id: "trip", label: "Above: Four days" }}
          side="left"
          text="This sheet works. Pick a price and type another one, or write Kask where it says Tamm. The green row settles it again."
          next={
            <>
              Rasmus kept his own list. It comes in{" "}
              <TrailLink to="excel">from Excel</TrailLink>
            </>
          }
        >
          <SettleDemo />
        </TrailPage>
        <TrailPage
          id="excel"
          title="From Excel"
          sheet={CellSheet}
          back={{ id: "paid", label: "Above: Who paid" }}
          side="right"
          text="Open .xlsx, .ods and .csv files, with their tabs and formulas. Or copy cells in Excel or Google Sheets and paste them into the grid. A file you open here stays in your browser."
          next={
            <>
              When it all adds up, the Kasks get{" "}
              <TrailLink to="link">a link</TrailLink>
            </>
          }
        >
          <FileDemo />
        </TrailPage>
        <TrailPage
          id="link"
          title="A link"
          sheet={CellSheet}
          back={{ id: "excel", label: "Above: From Excel" }}
          side="left"
          text="Whoever has it sees every tab and changes nothing, with no account. Turn it off and that link never works again. Turn it on and there is a new one."
          next={
            <>
              The people in your workspace need no link. They have{" "}
              <TrailLink to="app">the whole sheet</TrailLink>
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
            alt="Soroi Sheets with the costs of a trip, a sum for each family and the formula of the open cell"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              The whole sheet
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Everyone in the workspace edits the same one and sees the others'
              changes within seconds. In the browser, or as an app for Linux and
              macOS that keeps your sheets on your computer and needs no
              account. Your own AI agent can read and fill them over MCP. What
              is new is under <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={CellSheet}
          back={{ id: "app", label: "Above: The whole sheet" }}
          side="right"
          text="What is new in Sheets, latest first."
          next={
            <>
              Your first number goes into <TrailLink to="new">A1</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <EmptySheet signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
