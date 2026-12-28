import type { HeroScene } from "~/features/landing/hero-script";
import { HeroItem } from "~/features/landing/components/HeroItem";
import { homeItems } from "~/features/landing/demo-home";
import { COPIED_ITEM } from "~/features/landing/hero-script";

// The personal vault: sealed boxes until the master password opens them.
export function HeroVault({ scene }: { scene: HeroScene }) {
  return (
    <div className="bg-surface rounded-panel shadow-menu p-5 sm:p-7">
      <p className="font-display pb-2 text-lg font-medium tracking-tight">
        Personal
      </p>
      <ul className="flex flex-col">
        {homeItems.map((item, index) => (
          <HeroItem
            key={item.id}
            item={item}
            open={index < scene.opened}
            pressed={scene.pressed && item.id === COPIED_ITEM}
            copied={scene.copied && item.id === COPIED_ITEM}
          />
        ))}
      </ul>
      <div className="flex h-14 items-end">
        <p
          data-here={scene.copied || undefined}
          className="secrets-toast bg-raised rounded-control px-4 py-2.5 text-sm font-medium"
        >
          Copied. The clipboard clears in 30 s.
        </p>
      </div>
    </div>
  );
}
