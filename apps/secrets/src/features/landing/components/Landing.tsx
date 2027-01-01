import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { GenerateDemo } from "~/features/landing/components/GenerateDemo";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { KeyTag } from "~/features/landing/components/KeyTag";
import { RotateDemo } from "~/features/landing/components/RotateDemo";
import { SealedDemo } from "~/features/landing/components/SealedDemo";
import { ShareDemo } from "~/features/landing/components/ShareDemo";
import { WifiSheet } from "~/features/landing/components/WifiSheet";
import { landingShots } from "~/features/landing/landing-shots";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function Landing() {
  const signInHref = accountLoginUrl("/");
  return (
    <TrailLanding app="secrets" domain={SOROI_DOMAIN} signInHref={signInHref}>
      <HeroDemo signInHref={signInHref} />
      <TrailSections>
        <p id="rest" className="trail-statement font-display font-medium">
          The rest can be long, odd and{" "}
          <TrailLink to="different">all different</TrailLink>
        </p>
        <TrailPage
          id="different"
          title="All different"
          sheet={KeyTag}
          back={{ id: "rest", label: "Opened from One password" }}
          side="left"
          text="Generate writes 24 random characters that nobody has to learn. Set them on the site, then save them here. The old password stays in the item's history, in case the site did not take the new one."
          next={
            <>
              What we get to store is{" "}
              <TrailLink to="box">a sealed box</TrailLink>
            </>
          }
        >
          <GenerateDemo />
        </TrailPage>
        <TrailPage
          id="box"
          title="A sealed box"
          sheet={KeyTag}
          back={{ id: "different", label: "Opened from All different" }}
          side="right"
          text="Name, username and value are encrypted before they leave your browser. Your master password and a secret key open them, and we get neither. Forgot the password? Your recovery kit gets you back in. Type and watch."
          next={
            <>
              Tonight the neighbour needs the alarm code. Send{" "}
              <TrailLink to="link">a link that ends</TrailLink>
            </>
          }
        >
          <SealedDemo />
        </TrailPage>
        <TrailPage
          id="link"
          title="A link that ends"
          sheet={KeyTag}
          back={{ id: "box", label: "Opened from A sealed box" }}
          side="left"
          text="Your browser seals a copy with a new key and puts the key after the #, a part that browsers do not send to us. The link stops after the time or the views you pick."
          next={
            <>
              Family and coworkers get a shared project instead, until{" "}
              <TrailLink to="leaves">someone leaves</TrailLink>
            </>
          }
        >
          <ShareDemo />
        </TrailPage>
        <TrailPage
          id="leaves"
          title="Someone leaves"
          sheet={KeyTag}
          back={{ id: "link", label: "Opened from A link that ends" }}
          side="right"
          text="You pick the projects each person can read or edit. When someone goes, one button ends their access, and this list shows every secret they could see. Change it where it was issued, save it here, and its row clears."
          next={
            <>
              Shared or your own, it is all in{" "}
              <TrailLink to="app">your vault</TrailLink>
            </>
          }
        >
          <RotateDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="The personal vault in Soroi Secrets with logins, notes and 2FA codes"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your vault
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Logins with their 2FA codes, notes, API keys and env files. Press
              ⌘K, type a name and hit Enter to copy one. The desktop app fills a
              login when you ask. Only the names, never the values, are open to{" "}
              <TrailLink to="mcp">your AI agent</TrailLink>
            </p>
          </div>
        </section>
        <TrailAgent back="Opened from Your vault" side="right" sheet={KeyTag} />
        <TrailPage
          id="changes"
          title="Changes"
          sheet={KeyTag}
          back={{ id: "mcp", label: "Opened from Your AI agent" }}
          side="left"
          text="What is new in Secrets, latest first."
          next={
            <>
              That leaves the one everybody asks for,{" "}
              <TrailLink to="wifi">the Wi&#8209;Fi</TrailLink>
            </>
          }
        >
          <TrailChanges />
        </TrailPage>
        <section
          id="wifi"
          data-sheet="wifi"
          className="mx-auto w-full max-w-5xl"
        >
          <WifiSheet signInHref={signInHref} />
        </section>
      </TrailSections>
    </TrailLanding>
  );
}
