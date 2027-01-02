import type { PageNetwork } from "~/features/platforms/platform";
import { cn } from "@soroi/ui";
import { networkName } from "~/features/platforms/platform";

export function NetworkMark({ network }: { network: PageNetwork }) {
  return (
    <span
      title={networkName[network]}
      className={cn(
        "rounded-chip text-2xs grid size-5 shrink-0 place-items-center font-semibold text-white",
        network === "facebook" ? "bg-meta" : "bg-instagram",
      )}
    >
      {network === "facebook" ? "f" : "IG"}
    </span>
  );
}
