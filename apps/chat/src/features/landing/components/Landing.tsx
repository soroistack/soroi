import { appLogos } from "@soroi/suite";
import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { DemoChat } from "~/features/landing/components/DemoChat";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { MessageSheet } from "~/features/landing/components/MessageSheet";
import { PersonAvatar } from "~/features/landing/components/PersonAvatar";
import { SheetMessage } from "~/features/landing/components/SheetMessage";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { ThreadDemo } from "~/features/landing/components/ThreadDemo";
import { ToolsDemo } from "~/features/landing/components/ToolsDemo";
import { UnreadDemo } from "~/features/landing/components/UnreadDemo";
import { karin, liis, sectionId } from "~/features/landing/demo-messages";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <DemoChat>
      <TrailLanding app="chat" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p id="karin" className="trail-statement font-display font-medium">
            Karin had the morning off. She reads one question with a tick, or
            all <TrailLink to="replies">5 replies</TrailLink>
          </p>
          <TrailPage
            id="replies"
            title="5 replies"
            sheet={MessageSheet}
            back={{ id: "karin", label: "In reply to Karin" }}
            side="left"
            text="The whole talk stays under the question and out of the channel. Write one more. Name Jaan with an @, or start an emoji with a colon."
            next={
              <>
                Whoever you name gets a notice. For everyone else{" "}
                <TrailLink to="wait">it can wait</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.replies}
              avatar={<PersonAvatar person={liis} />}
            />
            <ThreadDemo />
          </TrailPage>
          <TrailPage
            id="wait"
            title="It can wait"
            sheet={MessageSheet}
            back={{ id: "replies", label: "In reply to 5 replies" }}
            side="right"
            text="A channel with something new turns bold. A number means it is for you: your name, a direct message, or an answer in your thread. Open one, and a line shows where you stopped."
            next={
              <>
                Not all of it comes from people. Some comes from{" "}
                <TrailLink to="tools">other tools</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.wait}
              avatar={<PersonAvatar person={karin} />}
            />
            <UnreadDemo />
          </TrailPage>
          <TrailPage
            id="tools"
            title="Other tools"
            sheet={MessageSheet}
            back={{ id: "wait", label: "In reply to It can wait" }}
            side="left"
            text="A channel can have a secret address. Your web shop, a server or a script posts to it, in the same format as for Slack. Change the text and post it."
            next={
              <>
                People, tools and threads, all in{" "}
                <TrailLink to="app">your chat</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.tools}
              avatar={
                <span className="bg-raised text-fg-muted grid size-10 place-items-center rounded-full text-sm font-medium">
                  WS
                </span>
              }
            />
            <ToolsDemo />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="Soroi Chat with the channel list, the channel #kitchen and an open thread"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your chat
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                In the browser, on a computer or a phone. Press ⌘K to jump to a
                channel or a person, drop photos and files into a message, and
                add emojis of your own. Your own AI agent can read and post over
                MCP, and its messages say so. What is new is under{" "}
                <TrailLink to="changes">Changes</TrailLink>
              </p>
            </div>
          </section>
          <TrailPage
            id="changes"
            title="Changes"
            sheet={MessageSheet}
            back={{ id: "app", label: "In reply to Your chat" }}
            side="right"
            text="What is new in Chat, latest first."
            next={
              <>
                The next message is yours, in{" "}
                <TrailLink to="general">#general</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.changes}
              avatar={
                <img
                  src={appLogos.chat}
                  alt=""
                  className="size-10 rounded-full"
                />
              }
            />
            <TrailChanges />
          </TrailPage>
          <StartSheet signInHref={signInHref} />
        </TrailSections>
      </TrailLanding>
    </DemoChat>
  );
}
