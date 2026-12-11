import type { Options, Platform } from "./core.js";
import type { Frame } from "./stack.js";
import { addBreadcrumb, captureException, setupClient } from "./core.js";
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

const hasWindow = typeof window !== "undefined";
const sources = new Map<string, Promise<string[] | null>>();

// Same-origin scripts are fetched again (from the HTTP cache) to show the lines around the error.
function linesOf(url: string) {
  let found = sources.get(url);
  if (!found) {
    found = fetch(url)
      .then((response) => (response.ok ? response.text() : null))
      .then((text) => text?.split("\n") ?? null)
      .catch(() => null);
    sources.set(url, found);
  }
  return found;
}

async function addSourceContext(frames: Frame[]) {
  return Promise.all(
    frames.map(async (frame) => {
      if (!frame.inApp || !frame.line) return frame;
      const lines = await linesOf(frame.file);
      return lines
        ? { ...frame, context: contextFromLines(lines, frame.line) }
        : frame;
    }),
  );
}

function browserTags() {
  const ua = navigator.userAgent;
  const browser = /(Firefox|Edg|OPR|Chrome|Safari)\/(\d+)/.exec(ua);
  const names: Record<string, string> = { Edg: "Edge", OPR: "Opera" };
  const os = /(Windows|Mac OS X|Android|iPhone OS|iPad|Linux)/.exec(ua)?.[1];
  return {
    browser: browser
      ? `${names[browser[1] ?? ""] ?? browser[1]} ${browser[2]}`
      : "Unknown",
    os: (os ?? "Unknown")
      .replace("Mac OS X", "macOS")
      .replace("iPhone OS", "iOS"),
    url: location.pathname,
  };
}

function describeTarget(target: EventTarget | null) {
  const element =
    target instanceof Element
      ? target.closest("button, a, [role=button], input, label")
      : null;
  if (!element) return null;
  const text = element.textContent?.trim().replace(/\s+/g, " ").slice(0, 80);
  return (
    text || element.getAttribute("aria-label") || element.tagName.toLowerCase()
  );
}

function install() {
  if (!hasWindow) return;
  window.addEventListener("error", (event) => {
    captureException(event.error ?? new Error(event.message));
  });
  window.addEventListener("unhandledrejection", (event) => {
    captureException(event.reason);
  });
  document.addEventListener(
    "click",
    (event) => {
      const label = describeTarget(event.target);
      if (label) addBreadcrumb({ category: "click", message: label });
    },
    true,
  );
  const pushState = history.pushState.bind(history);
  history.pushState = (...args: Parameters<History["pushState"]>) => {
    pushState(...args);
    addBreadcrumb({ category: "navigation", message: location.pathname });
  };
  window.addEventListener("popstate", () =>
    addBreadcrumb({ category: "navigation", message: location.pathname }),
  );
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    // The SDK's own requests would only add noise.
    if (/\/api\/[\w-]+\/(events|reports)(\?|$)/.test(url)) {
      return originalFetch(input, init);
    }
    try {
      const response = await originalFetch(input, init);
      addBreadcrumb({
        category: "fetch",
        message: `${method} ${url} ${response.status}`,
        level: response.status >= 400 ? "warning" : "info",
      });
      return response;
    } catch (error) {
      addBreadcrumb({
        category: "fetch",
        message: `${method} ${url} failed`,
        level: "error",
      });
      throw error;
    }
  };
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

const platform: Platform = {
  server: false,
  name: "javascript",
  // Bundlers in dev mode name files webpack-internal:///./app/page.tsx.
  isInApp: (file) =>
    hasWindow &&
    (file.startsWith(location.origin) || /^webpack(-internal)?:/.test(file)) &&
    !file.includes("node_modules"),
  addSourceContext: (frames) =>
    hasWindow ? addSourceContext(frames) : Promise.resolve(frames),
  defaultTags: () => (hasWindow ? browserTags() : {}),
  defaultRequest: () =>
    hasWindow
      ? {
          method: "GET",
          url: location.href,
          headers: { "user-agent": navigator.userAgent },
        }
      : undefined,
  install,
};

export function init(options: Options) {
  setupClient(options, platform);
}

// For createSoroi from @soroi/sdk/client: use: [errors()].
export const errors = errorsProduct(init);
