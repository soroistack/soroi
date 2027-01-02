import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { BudgetDemo } from "~/features/landing/components/BudgetDemo";
import { CellSheet } from "~/features/landing/components/CellSheet";
import { EmptySheet } from "~/features/landing/components/EmptySheet";
import { FileDemo } from "~/features/landing/components/FileDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LinkDemo } from "~/features/landing/components/LinkDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="sheets" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="stove" className="trail-statement font-display font-medium">
          A stove that costs more changes{" "}
          <TrailLink to="left">what is left</TrailLink>
        </p>
        <TrailPage
          id="left"
          title="What is left"
          sheet={CellSheet}
          back={{ id: "stove", label: "Above: The stove" }}
          side="left"
          text="This sheet works. Pick a price and type another one, or add the sauna stones in row 7. The total and the green row follow."
          next={
            <>
              Rasmus builds the sauna. His offer comes in{" "}
              <TrailLink to="excel">from Excel</TrailLink>
            </>
          }
        >
          <BudgetDemo />
        </TrailPage>
        <TrailPage
          id="excel"
          title="From Excel"
          sheet={CellSheet}
          back={{ id: "left", label: "Above: What is left" }}
          side="right"
          text="Open .xlsx, .ods and .csv files, with their tabs and formulas. Or copy cells in Excel or Google Sheets and paste them into the grid. A file you open here stays in your browser."
          next={
            <>
              The bank wants to see the budget. Send them{" "}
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
              This one holds the costs of a trip. Everyone in the workspace
              edits the same sheet and sees the others' changes within seconds.
              In the browser, or as an app for Linux and macOS that keeps your
              sheets on your computer and needs no account. The typing you can
              leave to <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Above: The whole sheet"
          side="left"
          sheet={CellSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={CellSheet}
          back={{ id: "mcp", label: "Above: Your AI agent" }}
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
