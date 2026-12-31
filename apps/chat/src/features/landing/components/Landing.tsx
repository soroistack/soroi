import { appLogos } from "@soroi/suite";
import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
} from "@soroi/ui";
import { DemoChat } from "~/features/landing/components/DemoChat";
import { DirectDemo } from "~/features/landing/components/DirectDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { MessageSheet } from "~/features/landing/components/MessageSheet";
import { PersonAvatar } from "~/features/landing/components/PersonAvatar";
import { SheetMessage } from "~/features/landing/components/SheetMessage";
import { ShotPair } from "~/features/landing/components/ShotPair";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { ThreadDemo } from "~/features/landing/components/ThreadDemo";
import { ToolsDemo } from "~/features/landing/components/ToolsDemo";
import { WorkspacesDemo } from "~/features/landing/components/WorkspacesDemo";
import {
  karin,
  liis,
  oskar,
  sectionId,
} from "~/features/landing/demo-messages";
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
            The café talks about flour, the family about soup. Same app, same
            login, <TrailLink to="workspaces">two workspaces</TrailLink>
          </p>
          <TrailPage
            id="workspaces"
            title="Two workspaces"
            sheet={MessageSheet}
            back={{ id: "statement", label: "In reply to Liis" }}
            side="right"
            text="Each has its own people and its own channels. The café does not see the family, and the family does not see the café. A mark at the top says when the other one has something new. Switch, and write in both."
            next={
              <>
                Work talk has a topic. One question gets{" "}
                <TrailLink to="replies">5 replies</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.workspaces}
              avatar={<PersonAvatar person={liis} />}
            />
            <WorkspacesDemo />
          </TrailPage>
          <TrailPage
            id="replies"
            title="5 replies"
            sheet={MessageSheet}
            back={{ id: "workspaces", label: "In reply to Two workspaces" }}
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
                That was work. At home it is often{" "}
                <TrailLink to="direct">just you two</TrailLink>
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
            id="direct"
            title="Just you two"
            sheet={MessageSheet}
            back={{ id: "tools", label: "In reply to Other tools" }}
            side="left"
            text="A direct message is for one person, and the others in the workspace cannot open it. Send Oskar an emoji. Or write to yourself, and it is a note."
            next={
              <>
                Work and home, both in <TrailLink to="app">your chat</TrailLink>
              </>
            }
          >
            <SheetMessage
              id={sectionId.direct}
              avatar={<PersonAvatar person={oskar} />}
            />
            <DirectDemo />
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
                and files into a message, and add emojis of your own. Your own
                AI agent can read and post over MCP, and its messages say so.
                What is new is under <TrailLink to="changes">Changes</TrailLink>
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
