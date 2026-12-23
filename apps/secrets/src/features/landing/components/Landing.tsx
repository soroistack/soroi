import {
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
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
        <p id="forget" className="trail-statement font-display font-medium">
          Nobody forgets a password on their last day. Give it{" "}
          <TrailLink to="value">a new value</TrailLink>
        </p>
        <TrailPage
          id="value"
          title="A new value"
          sheet={KeyTag}
          back={{ id: "forget", label: "Opened from The last day" }}
          side="left"
          text="Change it where it was issued, then save it here, and its row clears. What they opened most comes first. The old value stays in the item's history."
          next={
            <>
              Someone who needs a secret just once gets no access at all, only{" "}
              <TrailLink to="link">a link that ends</TrailLink>
            </>
          }
        >
          <RotateDemo />
        </TrailPage>
        <TrailPage
          id="link"
          title="A link that ends"
          sheet={KeyTag}
          back={{ id: "value", label: "Opened from A new value" }}
          side="right"
          text="Your browser seals a copy with a new key and puts the key after the #, a part that browsers do not send to us. When you lose access to the project, your links end too."
          next={
            <>
              What we do get is <TrailLink to="box">a sealed box</TrailLink>
            </>
          }
        >
          <ShareDemo />
        </TrailPage>
        <TrailPage
          id="box"
          title="A sealed box"
          sheet={KeyTag}
          back={{ id: "link", label: "Opened from A link that ends" }}
          side="left"
          text="What you write is encrypted before it leaves your browser: name, username and value. The server keeps the box, its dates and who may open it, but it cannot look inside. Project names stay readable. Type and watch."
          next={
            <>
              With your key it all reads as plain text, in{" "}
              <TrailLink to="app">your vault</TrailLink>
            </>
          }
        >
          <SealedDemo />
        </TrailPage>
        <section
          id="app"
          data-sheet="app"
          className="flex scroll-mt-10 flex-col gap-10"
        >
          <TrailShot
            wide={landingShots.main}
            phone={landingShots.phone}
            alt="Soroi Secrets with the projects and items of a small sauna company"
          />
          <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
            <h2 className="trail-heading font-display font-medium lg:col-span-2">
              Your vault
            </h2>
            <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
              Logins with their 2FA codes, API keys, env files and notes. Press
              ⌘K, type a name and hit Enter to copy one. The desktop app fills a
              login when you ask. Your own AI agent can find an item and save
              one, but it never gets a value back. What is new is under{" "}
              <TrailLink to="changes">Changes</TrailLink>
            </p>
          </div>
        </section>
        <TrailPage
          id="changes"
          title="Changes"
          sheet={KeyTag}
          back={{ id: "app", label: "Opened from Your vault" }}
          side="right"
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
