import { parseStack } from "../../sdk/src/errors/stack";
import { cleanAddresses } from "../../sdk/src/shared";

export type PhoneApp = {
  name: string;
  key: string;
  release: string | undefined;
  system: string;
};

export type Feedback = { kind: "bug" | "idea"; message: string; email: string };

type ErrorHandler = (error: unknown, isFatal?: boolean) => void;

type PhoneGlobals = {
  __DEV__?: boolean;
  ErrorUtils?: {
    getGlobalHandler: () => ErrorHandler;
    setGlobalHandler: (handler: ErrorHandler) => void;
  };
  HermesInternal?: {
    enablePromiseRejectionTracker?: (options: {
      allRejections: boolean;
      onUnhandled: (id: number, reason: unknown) => void;
    }) => void;
  } | null;
};

const EVENTS_URL = "https://monitor.soroi.dev/api/sdk/events";
const FEEDBACK_URL = "https://issues.soroi.dev/api/sdk/feedback";
const MAX_EVENTS = 30;
const FATAL_WAIT_MS = 2000;

let app: PhoneApp | null = null;
let lastEventId: string | null = null;
let sentEvents = 0;
const reported = new WeakSet<object>();

export function startReports(phoneApp: PhoneApp) {
  const first = app === null;
  app = phoneApp;
  const phone = globalThis as PhoneGlobals;
  if (!first || phone.__DEV__) return;
  const before = phone.ErrorUtils?.getGlobalHandler();
  phone.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    const sent = send(error, isFatal ? "fatal" : "error");
    if (!isFatal) return before?.(error, isFatal);
    const wait = new Promise((resolve) => setTimeout(resolve, FATAL_WAIT_MS));
    void Promise.race([sent, wait]).then(() => before?.(error, isFatal));
  });
  phone.HermesInternal?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_, reason) => void send(reason, "error"),
  });
}

export function reportError(error: unknown) {
  if (!(globalThis as PhoneGlobals).__DEV__) void send(error, "error");
}

async function send(value: unknown, level: "fatal" | "error") {
  if (!app || sentEvents >= MAX_EVENTS) return;
  const error = value instanceof Error ? value : new Error(String(value));
  if (reported.has(error)) return;
  reported.add(error);
  sentEvents++;
  const id = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const stack = error.stack?.replaceAll("(address at ", "(");
  await post(EVENTS_URL, app.key, {
    id,
    timestamp: new Date().toISOString(),
    platform: "react-native",
    level,
    release: app.release,
    environment: "production",
    exception: {
      type: error.name,
      message: cleanAddresses(error.message).slice(0, 5000),
      frames: parseStack(stack, (file) => !file.includes("InternalBytecode")),
    },
    tags: { app: app.name, os: app.system },
  }).then(
    (stored) => {
      if (stored) lastEventId = id;
    },
    () => undefined,
  );
}

export async function sendFeedback({ kind, message, email }: Feedback) {
  if (!app) return false;
  return post(FEEDBACK_URL, app.key, {
    kind,
    message: message.trim(),
    email: email.trim() || undefined,
    release: app.release,
    environment: "production",
    tags: { app: app.name, os: app.system },
    lastEventId: (kind === "bug" && lastEventId) || undefined,
  }).catch(() => false);
}

async function post(url: string, key: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Soroi-Key": key },
    body: JSON.stringify(body),
  });
  return response.ok;
}
