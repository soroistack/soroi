import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { ChatDemo } from "~/features/landing/components/ChatDemo";
import { CustomerSheet } from "~/features/landing/components/CustomerSheet";
import { DemoInbox } from "~/features/landing/components/DemoInbox";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { InboxDemo } from "~/features/landing/components/InboxDemo";
import { MailDemo } from "~/features/landing/components/MailDemo";
import { SiteSheet } from "~/features/landing/components/SiteSheet";
import { TeamSheet } from "~/features/landing/components/TeamSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <DemoInbox>
      <TrailLanding app="support" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p id="ten" className="trail-statement font-display font-medium">
            It is ten in the evening and you are off. Questions still come in
            through <TrailLink to="chat">the chat</TrailLink>
          </p>
          <TrailPage
            id="chat"
            title="The chat"
            sheet={CustomerSheet}
            back={{ id: "ten", label: "Re: Ten in the evening" }}
            side="left"
            text="It sits in the corner of your site, and nobody needs an account. Ask something, as a customer would. Whatever you write stays in this browser tab."
            next={
              <>
                Once it is sent it shows up in the inbox, and it is{" "}
                <TrailLink to="turn">your turn</TrailLink>
              </>
            }
          >
            <ChatDemo />
          </TrailPage>
          <TrailPage
            id="turn"
            title="Your turn"
            sheet={TeamSheet}
            back={{ id: "chat", label: "Re: The chat" }}
            side="right"
            text="A dot means that somebody waits. You are Liis here, so pick a question and answer it. Whoever answers first has the conversation, until they hand it on."
            next={
              <>
                If they left an address and closed the chat, the answer goes out{" "}
                <TrailLink to="mail">by e-mail</TrailLink>
              </>
            }
          >
            <InboxDemo />
          </TrailPage>
          <TrailPage
            id="mail"
            title="By e-mail"
            sheet={CustomerSheet}
            back={{ id: "turn", label: "Re: Your turn" }}
            side="left"
            text="It comes from your business, signed by whoever answered. The customer simply replies, and the reply lands in the same conversation. Send one and see."
            next={
              <>
                Chat or e-mail, everything ends up in{" "}
                <TrailLink to="app">one inbox</TrailLink>
              </>
            }
          >
            <MailDemo />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="The Soroi Support inbox: open conversations on the left, one conversation with its answers on the right"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                One inbox
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                Everyone in the workspace sees the same questions and who has
                taken them. It has an e-mail address too, so forward your
                support address to it. Your own AI agent can read the questions
                and draft answers over MCP. What is new is under{" "}
                <TrailLink to="changes">Changes</TrailLink>
              </p>
            </div>
          </section>
          <TrailPage
            id="changes"
            title="Changes"
            sheet={TeamSheet}
            back={{ id: "app", label: "Re: One inbox" }}
            side="right"
            text="What is new in Support, latest first."
            next={
              <>
                The first question needs{" "}
                <TrailLink to="site">one line on your site</TrailLink>
              </>
            }
          >
            <TrailChanges />
          </TrailPage>
          <SiteSheet signInHref={signInHref} />
        </TrailSections>
      </TrailLanding>
    </DemoInbox>
  );
}
