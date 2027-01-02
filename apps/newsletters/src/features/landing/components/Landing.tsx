import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LeafletSheet } from "~/features/landing/components/LeafletSheet";
import { LeaveDemo } from "~/features/landing/components/LeaveDemo";
import { PeopleDemo } from "~/features/landing/components/PeopleDemo";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { WordsDemo } from "~/features/landing/components/WordsDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding
      app="newsletters"
      domain={SOROI_DOMAIN}
      signInHref={signInHref}
    >
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="shop" className="trail-statement font-display font-medium">
          The coffee roaster likes the mail about the holiday, but wants to say
          one thing in <TrailLink to="words">other words</TrailLink>
        </p>
        <TrailPage
          id="words"
          title="Other words"
          sheet={LeafletSheet}
          back={{ id: "shop", label: "From: the coffee roaster" }}
          side="left"
          text="Click a text in the mail and type. The design stays as it is. When you want another look, ask your agent again."
          next={
            <>
              Happy with it? Choose{" "}
              <TrailLink to="people">who gets it</TrailLink>
            </>
          }
        >
          <WordsDemo />
        </TrailPage>
        <TrailPage
          id="people"
          title="Who gets it"
          sheet={LeafletSheet}
          back={{ id: "words", label: "From: Other words" }}
          side="right"
          text="Bring your contacts in a CSV file and pick a group by its tags. People who unsubscribed, bounced or never said yes are left out."
          next={
            <>
              And whoever has had enough can{" "}
              <TrailLink to="leave">leave</TrailLink>
            </>
          }
        >
          <PeopleDemo />
        </TrailPage>
        <TrailPage
          id="leave"
          title="Leave"
          sheet={LeafletSheet}
          back={{ id: "people", label: "From: Who gets it" }}
          side="left"
          text="Every mail has an unsubscribe link, and it works at once. The address stays on the list of people who left, also when you import it again."
          next={
            <>
              The next morning, look at{" "}
              <TrailLink to="app">how it went</TrailLink>
            </>
          }
        >
          <LeaveDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.results}
            phone={landingShots.phone}
            alt="A sent newsletter in Soroi Newsletters: how many people got it, how many addresses bounced, who unsubscribed, and the mail itself"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              How it went
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              See how many people got the mail, whose address bounced and who
              left. It goes out from your own domain through Soroi Send, now or
              at the time you set. For the next one, ask{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="From: How it went"
          side="right"
          sheet={LeafletSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={LeafletSheet}
          back={{ id: "mcp", label: "From: Your AI agent" }}
          side="left"
          text="What is new in Newsletters, latest first."
          next={
            <>
              Your customers are waiting for{" "}
              <TrailLink to="start">your news</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <StartSheet signInHref={signInHref} />
      </TrailSections>
    </TrailLanding>
  );
}
