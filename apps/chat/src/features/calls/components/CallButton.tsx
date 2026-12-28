import { buttonVariants } from "@soroi/ui";
import { Video } from "lucide-react";
import { useOpenCalls } from "~/features/calls/components/use-open-calls";
import { useStartCall } from "~/features/calls/components/use-start-call";

// In the channel header: starts a call, or joins the one that runs in this channel.
export function CallButton({ channelId }: { channelId: string }) {
  const running = useOpenCalls().find((call) => call.channelId === channelId);
  const { startCall, starting } = useStartCall(channelId);
  if (running?.link)
    return (
      <a
        href={running.link}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ variant: "primary", size: "sm" })}
      >
        <Video />
        Join call
      </a>
    );
  return (
    <button
      type="button"
      onClick={() => void startCall()}
      disabled={starting}
      aria-label="Start a call"
      title="Start a call"
      className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-9 shrink-0 cursor-pointer place-items-center transition-colors disabled:cursor-default disabled:opacity-50"
    >
      <Video className="size-4" />
    </button>
  );
}
