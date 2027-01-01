import type { Channel } from "~/features/chat/types";
import { useEffect, useState } from "react";
import { loadLatest, loadOlder } from "~/features/chat/actions";
import { useChat } from "~/features/chat/store";
import { showError } from "~/features/notice/notice";
import { isApiError } from "~/features/sync/api";
import { useSyncStatus } from "~/features/sync/status";

/** Brings the messages that sync does not: older ones, and channels the person is not in. */
export function useHistory(channel: Channel) {
  const joined = useChat((state) => channel.id in state.reads);
  const from = useChat((state) => state.rooms[channel.id]?.from ?? null);
  const { online } = useSyncStatus();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const missing = from === null;
  // Sync brings the channel row of every channel, so it tells when a look into one is out of date.
  const version = joined ? null : channel.lastMessageAt;

  useEffect(() => {
    if (joined && !missing) return;
    if (online === false) return;
    loadLatest(channel.id).catch((error: unknown) => {
      if (!isApiError(error, "network")) showError(error);
    });
  }, [channel.id, joined, missing, version, online]);

  async function older() {
    if (loadingOlder || !from || online === false) return;
    setLoadingOlder(true);
    await loadOlder(channel.id).catch(() => {});
    setLoadingOlder(false);
  }

  return { joined, missing, loadingOlder, older: () => void older() };
}
