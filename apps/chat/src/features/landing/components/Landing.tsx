import { appLogos } from "@soroi/suite";
import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
} from "@soroi/ui";
import { Bot } from "lucide-react";
import { DemoChat } from "~/features/landing/components/DemoChat";
import { FamilyDemo } from "~/features/landing/components/FamilyDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { MessageSheet } from "~/features/landing/components/MessageSheet";
import { PersonAvatar } from "~/features/landing/components/PersonAvatar";
import { SheetMessage } from "~/features/landing/components/SheetMessage";
import { ShotPair } from "~/features/landing/components/ShotPair";
import { SidesDemo } from "~/features/landing/components/SidesDemo";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { ThreadDemo } from "~/features/landing/components/ThreadDemo";
import { ToolsDemo } from "~/features/landing/components/ToolsDemo";
import { aino, karin, liis, sectionId } from "~/features/landing/demo-messages";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <DemoChat>
      <TrailLanding app="chat" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p
            id="statement"
            className="trail-statement font-display font-medium"
          >
            The café talks about flour, the family about soup. One app, one
            login, <TrailLink to="sides">two sides</TrailLink>
          </p>
          <TrailPage
            id="sides"
            title="Two sides"
            sheet={MessageSheet}
            back={{ id: "statement", label: "In reply to Liis" }}
            side="right"
            text="Tamme kohvik is a workspace: channels, threads and everyone on the team. Personal is for the people you know, and the café never sees it. A mark at the top says when the other side has something new. Switch, and write in both."
            next={
              <>
                First the work side. One question gets{" "}
                <TrailLink to="replies">5 replies</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.sides}
              avatar={<PersonAvatar person={liis} />}
            />
            <SidesDemo />
          </TrailPage>
          <TrailPage
            id="replies"
            title="5 replies"
            sheet={MessageSheet}
            back={{ id: "sides", label: "In reply to Two sides" }}
            side="left"
            text="A thread keeps the whole talk under the question and out of the channel. Write one more. Name Jaan with an @, and he gets a notice. The others only see a bold channel."
            next={
              <>
                Not all of it comes from people. Some comes from{" "}
                <TrailLink to="tools">other tools</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.replies}
              avatar={<PersonAvatar person={karin} />}
            />
            <ThreadDemo />
          </TrailPage>
          <TrailPage
            id="tools"
            title="Other tools"
            sheet={MessageSheet}
            back={{ id: "replies", label: "In reply to 5 replies" }}
            side="right"
            text="A channel can have a secret address. Your web shop, a server or a script posts to it, in the same format as for Slack. Change the text and post it."
            next={
              <>
                That was work. On the other side is the{" "}
                <TrailLink to="family">Tamm family</TrailLink>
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
          <TrailPage
            id="family"
            title="Tamm family"
            sheet={MessageSheet}
            back={{ id: "tools", label: "In reply to Other tools" }}
            side="left"
            text="A personal chat is with one person, or with a group of up to 20. Ask people by e-mail, or send them an invite link. They need a Soroi login, but no workspace. Pick a message, press Reply, and your answer quotes it."
            next={
              <>
                Work and home, both in <TrailLink to="app">your chat</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.family}
              avatar={<PersonAvatar person={aino} />}
            />
            <FamilyDemo />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <ShotPair />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                Your chat
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                The café on the computer, the family on the phone, both in the
                browser. Press ⌘K to jump to a channel or a person, drop photos
                and files into a message, and start a call from any chat. One
                more can join the channel:{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <TrailAgent
            back="In reply to Your chat"
            side="left"
            sheet={MessageSheet}
          >
            <span className="chat-avatar">
              <span className="bg-raised text-fg-muted grid size-10 place-items-center rounded-full">
                <Bot aria-hidden className="size-5" />
              </span>
            </span>
          </TrailAgent>
          <TrailPage
            id="changes"
            title="Changes"
            sheet={MessageSheet}
            back={{ id: "mcp", label: "In reply to Your AI agent" }}
            side="right"
            text="What is new in Chat, latest first."
            next={
              <>
                The next message is yours. Say{" "}
                <TrailLink to="hello">hello</TrailLink>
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
