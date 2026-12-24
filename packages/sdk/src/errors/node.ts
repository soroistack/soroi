import { readFile } from "node:fs/promises";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";

import type { Options, Platform } from "./core.js";
import type { Frame } from "./stack.js";
import { addBreadcrumb, captureException, flush, setupClient } from "./core.js";
import { errorsProduct } from "./product.js";
import { contextFromLines } from "./stack.js";

export {
  addBreadcrumb,
  captureException,
  captureMessage,
  captureRequestError,
  expressErrorHandler,
  flush,
  isEnabled,
  lastEventId,
  sendReport,
  setTag,
  setUser,
  wrapHandler,
} from "./core.js";
export type {
  Breadcrumb,
  CaptureContext,
  HibiEvent,
  Level,
  Options,
  Report,
  SoroiEvent,
  Target,
  User,
} from "./core.js";
export type { ErrorsApi, ErrorsOptions } from "./product.js";

const files = new Map<string, Promise<string[] | null>>();

function pathOf(file: string) {
  return file.startsWith("file://") ? fileURLToPath(file) : file;
}

function isInApp(file: string) {
  // Next.js in dev mode names files webpack-internal:///(rsc)/./app/page.tsx.
  if (/^webpack(-internal)?:/.test(file)) return !file.includes("node_modules");
  return !(
    file.startsWith("node:") ||
    file.includes("node_modules") ||
    file.startsWith("internal/") ||
    !(
      file.startsWith("/") ||
      file.startsWith("file://") ||
      /^[A-Z]:\\/.test(file)
    )
  );
}

async function addSourceContext(frames: Frame[]) {
  return Promise.all(
    frames.map(async (frame) => {
      if (!frame.inApp || !frame.line) return frame;
      const path = pathOf(frame.file);
      let lines = files.get(path);
      if (!lines) {
        lines = readFile(path, "utf8")
          .then((text) => text.split("\n"))
          .catch(() => null);
        files.set(path, lines);
      }
      const found = await lines;
      return found
        ? { ...frame, context: contextFromLines(found, frame.line) }
        : frame;
    }),
  );
}

// Node keeps running after an uncaught error only when some listener says so.
// When Soroi Monitor is the only listener, it sends the error and then exits like Node would.
async function exitAfterSend(error: unknown) {
  captureException(error, { level: "fatal" });
  await flush(2000);
  console.error(error);
  process.exit(1);
}

function install() {
  process.on("uncaughtException", (error) => {
    if (process.listenerCount("uncaughtException") > 1) {
      captureException(error, { level: "fatal" });
      return;
    }
    void exitAfterSend(error);
  });
  process.on("unhandledRejection", (reason) => {
    if (process.listenerCount("unhandledRejection") > 1) {
      captureException(reason);
      return;
    }
    void exitAfterSend(reason);
  });
  const originalError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    addBreadcrumb({
      category: "console",
      message: args.map(String).join(" ").slice(0, 300),
      level: "error",
    });
    originalError(...args);
  };
}

const runtime =
  "Bun" in globalThis
    ? `bun ${(globalThis as { Bun?: { version: string } }).Bun?.version}`
    : "Deno" in globalThis
      ? "deno"
      : `node ${process.versions.node}`;

const platform: Platform = {
  server: true,
  name: "node",
  isInApp,
  addSourceContext,
  defaultTags: () => ({ runtime, os: process.platform, server: hostname() }),
  defaultRequest: () => undefined,
  install,
};

export function init(options: Options) {
  setupClient(
    {
      ...options,
      environment: options.environment ?? process.env.NODE_ENV,
      release:
        options.release ??
        process.env.SOROI_RELEASE ??
        process.env.HIBI_RELEASE,
    },
    platform,
  );
}

// For createSoroi from @soroi/sdk/server: use: [errors()].
export const errors = errorsProduct(init);
