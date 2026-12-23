import type { MouseEvent } from "react";
import { useState } from "react";
import { ChannelPage } from "~/features/channels/components/ChannelPage";

// The app's own channel page. Its links would leave the landing page, so a thread opens in place.
export function DemoChannel({ channelId }: { channelId: string }) {
  const [thread, setThread] = useState<string | null>(null);

  function follow(event: MouseEvent) {
    const link = (event.target as Element).closest<HTMLAnchorElement>(
      'a[href^="/c/"]',
    );
    if (!link || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    event.stopPropagation();
    setThread(new URL(link.href).searchParams.get("thread"));
  }

  return (
    <div
      onClickCapture={follow}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <ChannelPage channelId={channelId} threadId={thread} />
    </div>
  );
}
