import type { HeroScene } from "~/features/landing/hero-script";
import { appUrl } from "@soroi/suite/urls";
import { cn } from "@soroi/ui";
import { heroMails } from "~/features/landing/hero-script";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The call that the shop's own code makes for every e-mail.
export function HeroRequest({ scene }: { scene: HeroScene }) {
  const mail = heroMails[scene.request]!;
  const fields = [
    { name: "from", value: "tellimused@kaskjatamm.ee", typed: 99 },
    { name: "to", value: mail.to[0]!, typed: scene.to },
    { name: "subject", value: mail.subject, typed: scene.subject },
  ];
  const typing = fields.find(({ value, typed }) => typed < value.length);
  return (
    <div className="bg-raised/50 px-4 py-4 font-mono text-xs leading-6 sm:px-6 sm:text-sm sm:leading-7">
      <p className="flex gap-3">
        <span className="min-w-0 flex-1 truncate">
          <span className="text-accent font-semibold">POST</span>{" "}
          {appUrl("send", SOROI_DOMAIN, "/api/emails")}
        </span>
        <span
          className={cn(
            "text-add shrink-0 transition-opacity duration-150",
            !scene.accepted && "opacity-0",
          )}
        >
          200 OK
        </span>
      </p>
      {fields.map(({ name, value, typed }) => (
        <p key={name} className="truncate">
          <span className="text-fg-subtle">{name}: </span>
          {value.slice(0, typed)}
          {typing?.name === name ? <span className="trail-caret" /> : null}
        </p>
      ))}
    </div>
  );
}
