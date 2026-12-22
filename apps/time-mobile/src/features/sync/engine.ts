import type { Meta } from "~/features/sync/data";
import type { SyncAnswer, Thread } from "~/features/sync/types";
import { AppState } from "react-native";
import { currentAccount } from "~/features/account/session";
import { dayStart } from "~/features/clock/clock";
import {
  getValue,
  pendingOps,
  saveAnswer,
  setValue,
} from "~/features/store/db";
import { isApiError, request } from "~/features/sync/api";
import { currentData, refreshData, setStatus } from "~/features/sync/data";
import { refusalsOf } from "~/features/sync/refusals";

const EVERY_MS = 30_000;
// The server takes at most 500 changes in one request.
const BATCH = 200;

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
    const account = currentAccount();
    try {
      const waiting = pendingOps();
      const ops = waiting.slice(0, BATCH);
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
      // The person signed out or switched the workspace during the request.
      if (currentAccount() !== account) return;
      if (pushToken) setValue("pushSent", pushToken);
      const refusals = refusalsOf(ops, answer.results, currentData().entries);
      if (refusals.length) {
        setValue("refusals", [...currentData().refusals, ...refusals]);
      }
      const { entries, ...meta } = answer.state;
      saveAnswer({
        sent: ops,
        results: answer.results,
        from: dayStart(meta.range.from).toISOString(),
        to: dayStart(meta.range.to).toISOString(),
        entries,
        meta: meta satisfies Meta,
      });
      refreshData();
      const all = answer.results.length === ops.length;
      if (all && waiting.length > ops.length) again = true;
      setStatus({
        online: true,
        lastSync: new Date().toISOString(),
        failure: all
          ? null
          : "Time could not save a change. The phone keeps it and tries again.",
      });
    } catch (error) {
      if (isApiError(error, "network")) setStatus({ online: false });
      else if (!isApiError(error, "unauthorized")) {
        setStatus({
          failure: error instanceof Error ? error.message : "Sync failed.",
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

export function closeRefusals() {
  setValue("refusals", []);
  refreshData();
}

/**
 * A question thread. Opening it clears its notice. Without a network the last copy shows, or the
 * question itself when the person never opened it.
 */
export async function loadThread(id: string) {
  try {
    const thread = await request<Thread>(
      `/api/mobile/question?id=${encodeURIComponent(id)}`,
    );
    setValue(`thread:${id}`, thread);
    return { thread, offline: false };
  } catch (error) {
    const copy = getValue<Thread>(`thread:${id}`) ?? firstMessageOf(id);
    if (copy && isApiError(error, "network")) {
      return { thread: copy, offline: true };
    }
    throw error;
  }
}

function firstMessageOf(id: string): Thread | null {
  const question = currentData().questions.find((item) => item.id === id);
  if (!question) return null;
  const createdAt = question.activityAt;
  return {
    question: { ...question, createdAt },
    messages: [
      {
        id,
        authorId: question.askedBy,
        body: question.firstMessage,
        createdAt,
      },
    ],
    entries: currentData().entries.filter(
      (entry) => entry.id === question.entryId,
    ),
    changes: [],
  };
}
