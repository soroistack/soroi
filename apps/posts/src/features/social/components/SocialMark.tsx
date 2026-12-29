import type { SocialNetwork } from "~/features/social/network";
import { cn } from "@soroi/ui";
import { socialNetworkName } from "~/features/social/network";

const marks: Record<SocialNetwork, { text: string; className: string }> = {
  x: { text: "X", className: "bg-fg text-canvas" },
  reddit: { text: "r/", className: "bg-reddit text-white" },
  hackernews: { text: "Y", className: "bg-hackernews text-white" },
  linkedin: { text: "in", className: "bg-linkedin text-white" },
  bluesky: { text: "B", className: "bg-bluesky text-white" },
  instagram: { text: "ig", className: "bg-instagram text-white" },
  facebook: { text: "f", className: "bg-facebook text-white" },
};

export function SocialMark({ network }: { network: SocialNetwork }) {
  return (
    <span
      title={socialNetworkName[network]}
      className={cn(
        "rounded-chip text-2xs grid size-5 shrink-0 place-items-center font-semibold",
        marks[network].className,
      )}
    >
      {marks[network].text}
    </span>
  );
}
