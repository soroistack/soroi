import { buttonVariants } from "@soroi/ui";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";

export function ConnectGoogle() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href="/api/google/connect" className={buttonVariants()}>
        <PlatformMark platform="google" />
        Connect Google Ads
      </a>
      <p className="text-fg-subtle text-sm">Meta comes next.</p>
    </div>
  );
}
