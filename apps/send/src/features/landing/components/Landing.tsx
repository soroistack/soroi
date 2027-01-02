import {
  TrailAgent,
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
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { LetterSheet } from "~/features/landing/components/LetterSheet";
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
        <p id="order" className="trail-statement font-display font-medium">
          A customer orders coffee, and your shop owes them a receipt. Sending
          it takes <TrailLink to="code">one call</TrailLink>
        </p>
        <TrailPage
          id="code"
          title="One call"
          sheet={EnvelopeSheet}
          back={{ id: "order", label: "From: a customer" }}
          side="left"
          text="Install the Soroi SDK, set your key and call send. Add copies, files and a reply address when you need them. Code in another language sends the same e-mail with one HTTP request."
          next={
            <>
              Your customers see that it comes from{" "}
              <TrailLink to="domain">your own domain</TrailLink>
            </>
          }
        >
          <CodeDemo />
        </TrailPage>
        <TrailPage
          id="domain"
          title="Your own domain"
          sheet={LetterSheet}
          back={{ id: "code", label: "From: One call" }}
          side="right"
          text="Send shows the DNS records to set and checks them every 10 minutes. Once it finds the required ones, your code can send from any address on the domain."
          next={
            <>
              Send also helps the domain keep{" "}
              <TrailLink to="again">a good name</TrailLink>
            </>
          }
        >
          <DomainDemo />
        </TrailPage>
        <TrailPage
          id="again"
          title="A good name"
          sheet={EnvelopeSheet}
          back={{ id: "domain", label: "From: Your own domain" }}
          side="left"
          text="Mail providers trust a sender less when it keeps writing to dead addresses, or to people who report spam. Send stops that by itself. Send two e-mails to the same person and compare."
          next={
            <>
              If a customer asks where an e-mail is, look up{" "}
              <TrailLink to="steps">what happened</TrailLink>
            </>
          }
        >
          <AgainDemo />
        </TrailPage>
        <TrailPage
          id="steps"
          title="What happened"
          sheet={LetterSheet}
          back={{ id: "again", label: "From: A good name" }}
          side="right"
          text="Pick an e-mail and read its steps, from your code to the server that took it or refused it. Your app can get the same news over signed webhooks."
          next={
            <>
              The e-mails of all your apps are in{" "}
              <TrailLink to="app">one log</TrailLink>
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
              30 days. To find out why one bounced, ask{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="From: One log" side="right" sheet={EnvelopeSheet} />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={EnvelopeSheet}
          back={{ id: "mcp", label: "From: Your AI agent" }}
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
