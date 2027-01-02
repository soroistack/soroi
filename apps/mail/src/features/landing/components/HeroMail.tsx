import type { HeroScene } from "~/features/landing/hero-script";
import { Avatar } from "@soroi/ui";
import { Check, Reply } from "lucide-react";
import { ADDRESSES } from "~/features/landing/demo-mail";
import { HERO_REPLY } from "~/features/landing/hero-script";

export function HeroMail({ scene }: { scene: HeroScene }) {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-5 p-5 sm:p-6">
      <p className="text-xl font-semibold">Apple juice for January</p>
      <div className="flex items-center gap-3 text-sm">
        <Avatar name="Rain Kask" email="rain@cafe.example" className="size-8" />
        <p className="min-w-0 truncate">
          <span className="font-medium">Rain Kask</span>{" "}
          <span className="text-fg-subtle">rain@cafe.example</span>
        </p>
        <span className="text-fg-subtle text-2xs ml-auto font-mono">15:00</span>
      </div>
      <p className="text-mail">
        Hi Mari! We would take 200 bottles again. Can you bring them next week?
      </p>
      <div className="bg-raised/70 rounded-control flex min-h-44 flex-col gap-2 p-4">
        <p className="text-fg-subtle flex items-center gap-2 text-sm">
          <Reply className="size-4" />
          {scene.writing ? `From ${ADDRESSES[1].address}` : "Reply"}
        </p>
        <p className="text-mail">
          {HERO_REPLY.slice(0, scene.typed)}
          {scene.writing && !scene.sent && <span className="trail-caret" />}
        </p>
        <p
          data-on={scene.sent || undefined}
          className="mail-sent text-accent mt-auto flex items-center gap-2 text-sm font-medium"
        >
          <Check className="size-4" />
          Sent through Gmail
        </p>
      </div>
    </div>
  );
}
