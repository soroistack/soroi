import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { BehindDemo } from "~/features/landing/components/BehindDemo";
import { DemoWorkspace } from "~/features/landing/components/DemoWorkspace";
import { FilesDemo } from "~/features/landing/components/FilesDemo";
import { FirstText } from "~/features/landing/components/FirstText";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { KeySheet } from "~/features/landing/components/KeySheet";
import { LanguageSection } from "~/features/landing/components/LanguageSection";
import { SiteDemo } from "~/features/landing/components/SiteDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { SectionLanguage } from "~/features/landing/section-language";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <DemoWorkspace>
      <TrailLanding
        app="translate"
        domain={SOROI_DOMAIN}
        signInHref={signInHref}
      >
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p
            id="every_change"
            className="trail-statement font-display font-medium"
          >
            Every change starts in one language. The others are{" "}
            <TrailLink to="behind">behind</TrailLink>
          </p>
          <LanguageSection
            id="behind"
            back="every_change"
            next="on_the_page"
            side="left"
          >
            <BehindDemo />
          </LanguageSection>
          <LanguageSection
            id="on_the_page"
            back="behind"
            next="your_files"
            side="right"
          >
            <SiteDemo />
          </LanguageSection>
          <LanguageSection
            id="your_files"
            back="on_the_page"
            next="app"
            side="left"
          >
            <FilesDemo />
          </LanguageSection>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="The texts of a boat rental site in Soroi Translate, a row per text and a column each for English, Estonian and Finnish"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your sheet
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                Search by key or by text, or show only what is missing or out of
                sync. Paste rows from a spreadsheet. Texts for the next release
                wait on a branch, and your own AI agent can write here over MCP.
                What is new is under <TrailLink to="changes">Changes</TrailLink>
              </p>
            </div>
          </section>
          <SectionLanguage.Provider
            value={{ sheetKey: "landing.changes", locale: "en", onPick: null }}
          >
            <TrailPage
              id="changes"
              title="Changes"
              sheet={KeySheet}
              back={{ id: "app", label: "Row above: Your sheet" }}
              side="right"
              text="What is new in Translate, latest first."
              next={
                <>
                  The next row is yours. It can be as short as{" "}
                  <TrailLink to="hello">hello</TrailLink>
                </>
              }
            >
              <TrailChanges />
            </TrailPage>
          </SectionLanguage.Provider>
          <FirstText signInHref={signInHref} />
        </TrailSections>
      </TrailLanding>
    </DemoWorkspace>
  );
}
