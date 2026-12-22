import { fetch } from "expo/fetch";
import { currentAccount } from "~/features/account/session";
import { authHeaders } from "~/features/sync/api";
import { readEvents } from "~/features/sync/sse";
import { setSyncStatus } from "~/features/sync/status";

type LiveKind = "message" | "channel" | "read" | "emoji" | "elsewhere";

const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 30_000;
// The server sends a ping every 25 seconds. Longer silence means the connection is dead.
const SILENCE_MS = 60_000;

/**
 * Keeps GET /api/events open and reconnects with a growing wait. React Native has no EventSource,
 * so the stream is read by hand. Reconnecting also tells the app that it is online again.
 */
export function openLiveStream(on: {
  onOpen: () => void;
  onEvent: (kind: LiveKind) => void;
}) {
  let closed = false;
  let retry = FIRST_RETRY_MS;
  let abort = new AbortController();
  let wait: ReturnType<typeof setTimeout> | null = null;

  async function connect() {
    const account = currentAccount();
    if (closed || !account) return;
    abort = new AbortController();
    let silence: ReturnType<typeof setTimeout> | null = null;
    const alive = () => {
      if (silence) clearTimeout(silence);
      silence = setTimeout(() => abort.abort(), SILENCE_MS);
    };
    try {
      alive();
      const res = await fetch(`${account.base}/api/events`, {
        headers: { ...authHeaders(account), Accept: "text/event-stream" },
        signal: abort.signal,
      });
      // sync.pull finds out what a 401 means. Here it only waits.
      if (!res.ok || !res.body) throw new Error(`Events: ${res.status}`);
      retry = FIRST_RETRY_MS;
      on.onOpen();
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let rest = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        const read = readEvents(rest + decoder.decode(value, { stream: true }));
        rest = read.rest;
        for (const data of read.events)
          on.onEvent((JSON.parse(data) as { kind: LiveKind }).kind);
      }
    } catch {
      if (!closed) setSyncStatus({ online: false });
    } finally {
      if (silence) clearTimeout(silence);
    }
    if (closed) return;
    wait = setTimeout(() => void connect(), retry);
    retry = Math.min(retry * 2, LAST_RETRY_MS);
  }

  void connect();
  return () => {
    closed = true;
    if (wait) clearTimeout(wait);
    abort.abort();
  };
}
