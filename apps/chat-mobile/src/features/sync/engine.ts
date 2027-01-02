import type { Emoji, Member, PullAnswer } from "~/features/chat/types";
import { AppState } from "react-native";
import { currentAccount, signOut } from "~/features/account/session";
import { applyPull } from "~/features/chat/merge";
import { changeChat, chat, flushChat } from "~/features/chat/store";
import { isApiError, isForbidden, mutate, query } from "~/features/sync/api";
import { openLiveStream } from "~/features/sync/live";
import { sendOutbox } from "~/features/sync/outbox";
import { setSyncStatus } from "~/features/sync/status";

// The live stream says that something changed, and a sync brings it. A sync also runs every minute
// while the app is open, in case an event got lost.
const EVERY_MS = 60_000;
// People and workspace emojis change rarely, so they come with every tenth sync and on their event.
const DIRECTORY_MS = 10 * 60_000;

let running: Promise<void> | null = null;
let again = false;
let directoryAt = 0;

async function sendReads() {
  for (const [channelId, seq] of Object.entries(chat().pendingReads)) {
    try {
      await mutate("channels.markRead", { channelId, seq });
    } catch (error) {
      if (!isApiError(error, "refused")) throw error;
    }
    const { [channelId]: sent, ...rest } = chat().pendingReads;
    // The line may have moved on while the request ran.
    if (sent === seq) changeChat({ pendingReads: rest });
  }
}

async function pullDirectory() {
  const [members, emojis] = await Promise.all([
    query<Member[]>("members.list"),
    query<Emoji[]>("emojis.list"),
  ]);
  directoryAt = Date.now();
  changeChat({ members, emojis });
}

async function run() {
  const account = currentAccount();
  if (!account) return;
  try {
    await sendReads();
    if (Date.now() - directoryAt > DIRECTORY_MS) await pullDirectory();
    const asOf = Date.now();
    const answer = await query<PullAnswer>("sync.pull", {
      cursor: chat().cursor,
    });
    // The account may have changed while the request ran.
    if (currentAccount() !== account) return;
    const { next, touched } = applyPull(chat(), answer, asOf);
    changeChat(next, touched);
    setSyncStatus({ online: true, lastSync: Date.now() });
  } catch (error) {
    // Only this answer means that the workspace is gone. Signing out deletes unsent messages, so a
    // server fault or a newer server must not cause it.
    if (isForbidden(error)) await signOut(true);
    else if (isApiError(error, "signedOut")) return;
    else if (error instanceof Error && "kind" in error)
      setSyncStatus({ online: false });
    else throw error;
  }
}

/** One sync at a time. A call during a sync runs one more after it. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

let soon: ReturnType<typeof setTimeout> | null = null;

/** Events come in groups, so they share one sync. */
function syncSoon() {
  soon ??= setTimeout(() => {
    soon = null;
    void syncNow();
  }, 120);
}

export function catchUp() {
  void syncNow();
  void sendOutbox();
}

/** Runs while signed in. The stream and the timer stop while the app is in the back. */
export function startSync() {
  directoryAt = 0;
  let stopFront: (() => void) | null = null;

  function toFront() {
    if (stopFront) return;
    catchUp();
    const closeStream = openLiveStream({
      onOpen: catchUp,
      onEvent: (kind) => {
        if (kind === "emoji") directoryAt = 0;
        if (kind !== "elsewhere") syncSoon();
      },
    });
    const timer = setInterval(catchUp, EVERY_MS);
    stopFront = () => {
      closeStream();
      clearInterval(timer);
      stopFront = null;
    };
  }

  toFront();
  const appState = AppState.addEventListener("change", (next) => {
    if (next === "active") toFront();
    else if (next === "background") {
      stopFront?.();
      flushChat();
    }
  });
  return () => {
    stopFront?.();
    appState.remove();
  };
}
