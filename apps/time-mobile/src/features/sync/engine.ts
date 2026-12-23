import type { Meta } from "~/features/sync/data";
import type { SyncAnswer, Thread } from "~/features/sync/types";
import { AppState } from "react-native";
import { dayStart } from "~/features/clock/clock";
import {
  getValue,
  pendingOps,
  removeOps,
  replaceEntries,
  setValue,
} from "~/features/store/db";
import { isApiError, request } from "~/features/sync/api";
import { currentData, refreshData, setStatus } from "~/features/sync/data";

const EVERY_MS = 30_000;

let running: Promise<void> | null = null;
let again = false;
let olderFrom: string | undefined;

/**
 * Sends the phone's changes and takes the server's answer. One sync at a time; a call during a
 * sync runs one more afterwards. Changes made during the request stay queued for the next one.
 */
export function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    setStatus({ syncing: true });
    try {
      const ops = pendingOps();
      const pushToken = getValue<string>("pushToken");
      const answer = await request<SyncAnswer>("/api/mobile/sync", {
        method: "POST",
        body: {
          ops,
          from: olderFrom,
          pushToken:
            pushToken && pushToken !== getValue<string>("pushSent")
              ? pushToken
              : undefined,
        },
      });
      if (pushToken) setValue("pushSent", pushToken);
      removeOps(answer.results.map((result) => result.op));
      const failed = answer.results.find((result) => !result.ok);
      const { entries, ...meta } = answer.state;
      replaceEntries(
        dayStart(meta.range.from).toISOString(),
        dayStart(meta.range.to).toISOString(),
        entries,
      );
      setValue("meta", meta satisfies Meta);
      refreshData();
      setStatus({
        online: true,
        lastSync: new Date().toISOString(),
        ...(failed && !failed.ok ? { problem: failed.error } : {}),
      });
    } catch (error) {
      if (isApiError(error, "network")) setStatus({ online: false });
      else if (!isApiError(error, "unauthorized")) {
        setStatus({
          problem: error instanceof Error ? error.message : "Sync failed.",
        });
      }
    } finally {
      setStatus({ syncing: false });
      running = null;
      if (again) {
        again = false;
        void sync();
      }
    }
  })();
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Syncs soon after a change. Taps in quick succession go in one request. */
export function syncSoon() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void sync();
  }, 400);
}

/** Gets the entries of an older week than the phone keeps. Later syncs keep it up to date. */
export function loadWeek(monday: string) {
  const range = currentData().range;
  if (!range || monday >= range.from) return;
  if (olderFrom && olderFrom <= monday) return;
  olderFrom = monday;
  void sync();
}

/** Syncs now, every 30 seconds while the app is open, and when it comes back to the front. */
export function startSyncLoop() {
  void sync();
  let interval: ReturnType<typeof setInterval> | null = setInterval(
    () => void sync(),
    EVERY_MS,
  );
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") {
      void sync();
      interval ??= setInterval(() => void sync(), EVERY_MS);
    } else if (interval) {
      clearInterval(interval);
      interval = null;
    }
  });
  return () => {
    if (interval) clearInterval(interval);
    subscription.remove();
    olderFrom = undefined;
  };
}

/** A question thread. Opening it clears its notice. Without a network the last copy shows. */
export async function loadThread(id: string) {
  try {
    const thread = await request<Thread>(
      `/api/mobile/question?id=${encodeURIComponent(id)}`,
    );
    setValue(`thread:${id}`, thread);
    return { thread, offline: false };
  } catch (error) {
    const cached = getValue<Thread>(`thread:${id}`);
    if (cached && isApiError(error, "network")) {
      return { thread: cached, offline: true };
    }
    throw error;
  }
}
