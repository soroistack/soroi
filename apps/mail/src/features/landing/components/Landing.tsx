import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { DoubtDemo } from "~/features/landing/components/DoubtDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { ListDemo } from "~/features/landing/components/ListDemo";
import { OldMailDemo } from "~/features/landing/components/OldMailDemo";
import { StampSheet } from "~/features/landing/components/StampSheet";
import { StartSheet } from "~/features/landing/components/StartSheet";
import { ThreadDemo } from "~/features/landing/components/ThreadDemo";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="mail" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="addresses" className="trail-statement font-display font-medium">
          One address for home and one for work. Read them both in{" "}
          <TrailLink to="list">one list</TrailLink>
        </p>
        <TrailPage
          id="list"
          title="One list"
          sheet={StampSheet}
          back={{ id: "addresses", label: "Older: Home and work" }}
          side="left"
          text="Every mail says which address it came to. Press 1 for all of them, 2 and 3 for one at a time. J and K move, E archives, and Z takes it back. Click the list once, then use your keys."
          next={
            <>
              Open a mail, and the whole talk is{" "}
              <TrailLink to="page">on one page</TrailLink>
            </>
          }
        >
          <ListDemo />
        </TrailPage>
        <TrailPage
          id="page"
          title="On one page"
          sheet={StampSheet}
          back={{ id: "list", label: "Older: One list" }}
          side="right"
          text="The messages, your answers and the files stay together. Pick the address you answer from. The answer leaves through Gmail, so the other side sees the address they know. Send this one."
          next={
            <>
              Marko is real. The next mail is{" "}
              <TrailLink to="doubt">not from your bank</TrailLink>
            </>
          }
        >
          <ThreadDemo />
        </TrailPage>
        <TrailPage
          id="doubt"
          title="Not from your bank"
          sheet={StampSheet}
          back={{ id: "page", label: "Older: On one page" }}
          side="left"
          text="Mail checks if the sender is who they say, and warns you when it cannot tell. Images stay off until you ask, so nobody learns that you opened the mail. Only you can read your mail here, and its text is encrypted where we keep it."
          next={
            <>
              That was today. You can also bring{" "}
              <TrailLink to="old">your old mail</TrailLink>
            </>
          }
        >
          <DoubtDemo />
        </TrailPage>
        <TrailPage
          id="old"
          title="Your old mail"
          sheet={StampSheet}
          back={{ id: "doubt", label: "Older: Not from your bank" }}
          side="right"
          text="Google Takeout gives you all your mail in one file. Upload it here, and Mail leaves out what it already has. Then one search goes back to the first mail. Look for a word."
          next={
            <>
              Old and new, all in <TrailLink to="app">your mail</TrailLink>
            </>
          }
        >
          <OldMailDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The Soroi Mail inbox with the mail of two addresses in one list and the labels beside it"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your mail
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Labels, drafts, spam and search work as you know them from Gmail,
              and every one of them has a key. Press ? to see them all. The
              boring part can go to{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="Older: Your mail" side="left" sheet={StampSheet} />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={StampSheet}
          back={{ id: "mcp", label: "Older: Your AI agent" }}
          side="right"
          text="What is new in Mail, latest first."
          next={
            <>
              You do not have to move everything today.{" "}
              <TrailLink to="start">Start with one address</TrailLink>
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
