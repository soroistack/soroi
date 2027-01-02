import {
  TrailAgent,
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
            id="where_it_shows"
            className="trail-statement font-display font-medium"
          >
            Not sure where a text shows? Change it{" "}
            <TrailLink to="on_the_page">on the page</TrailLink>
          </p>
          <LanguageSection
            id="on_the_page"
            back="where_it_shows"
            next="your_files"
            side="left"
          >
            <SiteDemo />
          </LanguageSection>
          <LanguageSection
            id="your_files"
            back="on_the_page"
            next="behind"
            side="right"
          >
            <FilesDemo />
          </LanguageSection>
          <LanguageSection id="behind" back="your_files" next="app" side="left">
            <BehindDemo />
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
                Click a row to see every change of that text, word by word. Show
                only what is missing or out of sync, or paste rows from a
                spreadsheet. Texts for the next release wait on a branch. The
                empty cells you can leave to{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <SectionLanguage.Provider
            value={{
              sheetKey: "landing.your_ai_agent",
              locale: "en",
              onPick: null,
            }}
          >
            <TrailAgent
              back="Row above: Your sheet"
              side="left"
              sheet={KeySheet}
            />
          </SectionLanguage.Provider>
          <SectionLanguage.Provider
            value={{ sheetKey: "landing.changes", locale: "en", onPick: null }}
          >
            <TrailPage
              id="changes"
              title="Changes"
              sheet={KeySheet}
              back={{ id: "mcp", label: "Row above: Your AI agent" }}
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
