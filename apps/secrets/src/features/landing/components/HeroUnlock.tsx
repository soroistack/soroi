import type { HeroScene } from "~/features/landing/hero-script";
import { Button, cn, inputClasses } from "@soroi/ui";
import { LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { homeItems } from "~/features/landing/demo-home";

// The unlock form of the app. The threads to all items start in its one field.
export function HeroUnlock({ scene }: { scene: HeroScene }) {
  const { typed, progress, unlocked } = scene;
  const Icon = unlocked ? LockKeyholeOpen : LockKeyhole;
  return (
    <div
      id="hub"
      data-sheet="hub"
      className="bg-surface rounded-panel shadow-menu flex h-full flex-col gap-5 p-5 sm:p-7"
    >
      <Icon
        className={cn(
          "size-6 transition-colors duration-300",
          unlocked ? "text-accent" : "text-fg-subtle",
        )}
      />
      <div className="flex min-h-18 flex-col gap-1">
        <p className="font-display text-lg font-medium tracking-tight">
          {unlocked ? "Your vault is open" : "Unlock your vault"}
        </p>
        <p className="text-fg-muted text-sm">
          {unlocked
            ? "It stays open in this tab until you lock it or reload the page."
            : "Your secrets open on this device. The server only stores them encrypted."}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">Master password</p>
        <div
          className={cn(
            inputClasses,
            "relative flex h-10 items-center",
            typed > 0 && !unlocked && "border-accent/70 bg-raised/80",
          )}
        >
          <span className="text-2xl leading-none tracking-tight">
            {"•".repeat(typed)}
          </span>
          {unlocked ? null : (
            <span className="secrets-caret bg-accent ml-px h-5 w-0.5" />
          )}
          {homeItems.map((item) => (
            <span
              key={item.id}
              data-link={item.id}
              className="absolute top-0 right-0 h-1/2"
            />
          ))}
        </div>
      </div>
      <p className="text-fg-muted text-sm">
        This browser keeps your secret key.
      </p>
      <Button
        variant={unlocked ? "secondary" : "primary"}
        loading={progress !== null}
        className="mt-auto self-start"
      >
        {unlocked
          ? "Lock"
          : progress === null
            ? "Unlock"
            : `Unlocking ${progress}%`}
      </Button>
    </div>
  );
}
