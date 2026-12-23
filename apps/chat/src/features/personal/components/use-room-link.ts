import { useSpace } from "~/features/personal/components/space-context";

/** Link props for a chat, or a thread in it, in the space of the page. */
export function useRoomLink() {
  const space = useSpace();
  return (channelId: string, thread?: string) => ({
    to:
      space === "personal"
        ? ("/personal/$channelId" as const)
        : ("/c/$channelId" as const),
    params: { channelId },
    search: thread ? { thread } : {},
  });
}
