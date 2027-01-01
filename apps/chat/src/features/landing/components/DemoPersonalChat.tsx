import type { MouseEvent } from "react";
import { PersonalChat } from "~/features/personal/components/PersonalChat";

export function DemoPersonalChat({
  channelId,
  onBack,
}: {
  channelId: string;
  onBack?: () => void;
}) {
  function stayHere(event: MouseEvent) {
    const target = event.target as Element;
    const back = target.closest('a[href="/personal"]');
    if (!back && !target.closest("button:has(h1)")) return;
    event.preventDefault();
    event.stopPropagation();
    if (back) onBack?.();
  }

  return (
    <div
      onClickCapture={stayHere}
      className="chat-personal-chat flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <PersonalChat channelId={channelId} autoFocus={false} />
    </div>
  );
}
