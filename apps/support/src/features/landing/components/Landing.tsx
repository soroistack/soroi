import {
  TrailAgent,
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
          <p id="ask" className="trail-statement font-display font-medium">
            A customer is on your site and has a question. They ask it in{" "}
            <TrailLink to="chat">the chat</TrailLink>
          </p>
          <TrailPage
            id="chat"
            title="The chat"
            sheet={CustomerSheet}
            back={{ id: "ask", label: "Re: A customer on your site" }}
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
                The answer shows in the chat. When the customer is not there, it
                can reach them <TrailLink to="mail">by e-mail</TrailLink>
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
            text="Customers can write by e-mail too, and your answer goes back the same way. It also goes by e-mail when somebody asked in the chat, left an address and closed the page. Their reply lands in the same conversation. Send one and see."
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
                taken them. The inbox has an e-mail address of its own, so
                forward your support address to it. The easy questions can go to{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <TrailAgent back="Re: One inbox" side="left" sheet={TeamSheet} />
          <TrailPage
            id="changes"
            title="Changes"
            sheet={TeamSheet}
            back={{ id: "mcp", label: "Re: Your AI agent" }}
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
