import type { Platform } from "~/features/platforms/platform";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { ConnectDialog } from "~/features/accounts/components/ConnectDialog";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";
import { PLATFORMS, platformName } from "~/features/platforms/platform";

export function ConnectButtons({ only }: { only?: Platform[] }) {
  const [open, setOpen] = useState<Platform | null>(null);
  const platforms = only ?? PLATFORMS;
  return (
    <div className="flex flex-wrap gap-2">
      {platforms.map((platform) => (
        <Button key={platform} onClick={() => setOpen(platform)}>
          <PlatformMark platform={platform} />
          Connect {platformName[platform]}
        </Button>
      ))}
      {open ? (
        <ConnectDialog platform={open} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}
