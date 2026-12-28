import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { AgainDemo } from "~/features/landing/components/AgainDemo";
import { CodeDemo } from "~/features/landing/components/CodeDemo";
import { DomainDemo } from "~/features/landing/components/DomainDemo";
import { EnvelopeSheet } from "~/features/landing/components/EnvelopeSheet";
import { FoldedSheet } from "~/features/landing/components/FoldedSheet";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LogDemo } from "~/features/landing/components/LogDemo";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="send" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="never" className="trail-statement font-display font-medium">
          A customer says the receipt never came. Look up the address and see{" "}
          <TrailLink to="steps">what happened</TrailLink>
        </p>
        <TrailPage
          id="steps"
          title="What happened"
          sheet={EnvelopeSheet}
          back={{ id: "never", label: "From: a customer" }}
          side="left"
          text="Pick an e-mail and read its steps, from your app to the server that took it or refused it. The answer of that server is there word for word."
          next={
            <>
              An address that bounced for good gets{" "}
              <TrailLink to="again">no second e-mail</TrailLink>
            </>
          }
        >
          <LogDemo />
        </TrailPage>
        <TrailPage
          id="again"
          title="No second e-mail"
          sheet={FoldedSheet}
          back={{ id: "steps", label: "From: What happened" }}
          side="right"
          text="Mail providers trust a sender less when it keeps writing to dead addresses, or to people who report spam. Send stops that by itself. Send two e-mails to the same person and compare."
          next={
            <>
              They trust a sender more when the e-mail comes from{" "}
              <TrailLink to="domain">your own domain</TrailLink>
            </>
          }
        >
          <AgainDemo />
        </TrailPage>
        <TrailPage
          id="domain"
          title="Your own domain"
          sheet={EnvelopeSheet}
          back={{ id: "again", label: "From: No second e-mail" }}
          side="left"
          text="Send shows the DNS records to set and checks them every 10 minutes. It sends from the domain once it finds the required ones."
          next={
            <>
              Then the first e-mail takes{" "}
              <TrailLink to="code">a few lines of code</TrailLink>
            </>
          }
        >
          <DomainDemo />
        </TrailPage>
        <TrailPage
          id="code"
          title="A few lines of code"
          sheet={FoldedSheet}
          back={{ id: "domain", label: "From: Your own domain" }}
          side="right"
          text="Install the Soroi SDK, give it your key and the address you send from. An app in another language sends one HTTP request. Signed webhooks tell your app what happened."
          next={
            <>
              Whatever your apps send, your team finds it in{" "}
              <TrailLink to="app">one log</TrailLink>
            </>
          }
        >
          <CodeDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The log of Soroi Send: recipients, subjects, the status of each e-mail and when it was sent"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              One log
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Find an e-mail by its address or subject, or show only the ones
              that bounced. Every app gets its own API key, so you can revoke
              one without the others. The content of an e-mail is deleted after
              30 days. Your own AI agent can read the log over MCP, but never
              the content. What is new is under{" "}
              <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={EnvelopeSheet}
          back={{ id: "app", label: "From: One log" }}
          side="left"
          text="What is new in Send, latest first."
          next={
            <>
              All that is missing is{" "}
              <TrailLink to="start">your first e-mail</TrailLink>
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
