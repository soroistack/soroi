import type { HeroScene } from "~/features/landing/hero-script";
import { SecretLine } from "~/features/landing/components/SecretLine";
import { peeter, revokedAt, seenItems } from "~/features/landing/demo-team";
import { formatTime } from "~/ui/format-time";

// The secrets of a person. After the revoke the same rows are the rotation list.
export function HeroSecrets({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="list"
      className="bg-surface rounded-panel shadow-menu relative p-5 sm:p-7"
    >
      <div className="flex min-h-14 flex-wrap items-baseline justify-between gap-x-4 pb-2">
        <p className="text-lg font-medium">
          {peeter.name}{" "}
          <span className="text-fg-muted font-normal">
            {scene.revoked ? "could see these" : "can see these"}
          </span>
        </p>
        <span
          data-here={scene.revoked || undefined}
          className="secrets-fade text-fg-subtle text-caption"
        >
          Access ended {formatTime(revokedAt)}
        </span>
      </div>
      <ul className="flex flex-col">
        {seenItems.map((item, index) => (
          <li key={item.id} className="relative flex items-center gap-3 py-3">
            <span data-sheet={item.id} className="secrets-end" />
            <SecretLine item={item} counted={index < scene.counted} />
          </li>
        ))}
      </ul>
    </div>
  );
}
