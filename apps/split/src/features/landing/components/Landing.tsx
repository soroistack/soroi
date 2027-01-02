import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { BillSheet } from "~/features/landing/components/BillSheet";
import { CentDemo } from "~/features/landing/components/CentDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LogDemo } from "~/features/landing/components/LogDemo";
import { PayBackDemo } from "~/features/landing/components/PayBackDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="split" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="ten" className="trail-statement font-display font-medium">
          Ten euros, three people. Someone has to take{" "}
          <TrailLink to="cent">the extra cent</TrailLink>
        </p>
        <TrailPage
          id="cent"
          title="The extra cent"
          sheet={BillSheet}
          back={{ id: "ten", label: "Carried over from Ten euros" }}
          side="left"
          text="Every share is whole cents, and the shares always add up to the bill. Try your own amount. 12.40+8.60 works too, for a long receipt."
          next={
            <>
              Now everyone knows their part. What is left is{" "}
              <TrailLink to="paying">paying it back</TrailLink>
            </>
          }
        >
          <CentDemo />
        </TrailPage>
        <TrailPage
          id="paying"
          title="Paying it back"
          sheet={BillSheet}
          back={{ id: "cent", label: "Carried over from The extra cent" }}
          side="right"
          text="Add your IBAN, Revolut, PayPal or Wise once, and the people in your groups see where to pay. In euros, a banking app can scan the code. The one who gets the money confirms it."
          next={
            <>
              Changed your mind, or typed it wrong? It is all in{" "}
              <TrailLink to="log">the log</TrailLink>
            </>
          }
        >
          <PayBackDemo />
        </TrailPage>
        <TrailPage
          id="log"
          title="The log"
          sheet={BillSheet}
          back={{ id: "paying", label: "Carried over from Paying it back" }}
          side="left"
          text="Anyone in the group can fix a bill, and everyone sees who did it, what it was before and what it is now. A deleted one can come back."
          next={
            <>
              Bills, balances and the log live together in{" "}
              <TrailLink to="app">your group</TrailLink>
            </>
          }
        >
          <LogDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="A trip in Soroi Split: the bills on the left, the balances and the payment that is left on the right"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your group
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              A trip, a flat, the lunch at work. Add friends by name, no account
              needed, or invite them by e-mail to see it too. Download the whole
              group as CSV. Too many bills? Give them to{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent
          back="Carried over from Your group"
          side="left"
          sheet={BillSheet}
        />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={BillSheet}
          back={{ id: "mcp", label: "Carried over from Your AI agent" }}
          side="right"
          text="What is new in Split, latest first."
          next={
            <>
              The next group is yours. It starts with{" "}
              <TrailLink to="even">everyone even</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <section
          id="even"
          data-sheet="even"
          className="mx-auto w-full max-w-4xl"
        >
          <BillSheet className="flex flex-col items-start gap-8 px-6 pt-14 pb-16 sm:px-16 sm:pt-20 sm:pb-24">
            <h2 className="trail-title font-display font-semibold">
              Everyone is even
            </h2>
            <p className="text-fg-muted max-w-xl text-lg leading-8">
              Make a group for the next trip, name the people, and add the first
              bill when someone pays.
            </p>
            <a
              href={signInHref}
              className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
            >
              Sign in
            </a>
          </BillSheet>
        </section>
      </TrailSections>
    </TrailLanding>
  );
}
