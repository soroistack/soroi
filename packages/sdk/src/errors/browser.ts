import type { Options, Platform } from "./core.js";
import type { Frame } from "./stack.js";
import {
  addBreadcrumb,
  captureConsoleError,
  captureException,
  setupClient,
} from "./core.js";
import { browserTags } from "./browser-tags.js";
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

function describeTarget(target: EventTarget | null) {
  const element =
    target instanceof Element
      ? target.closest("button, a, [role=button], input, label")
      : null;
  if (!element) return null;
  // The label first: the text of a button can be a secret, like the 2FA codes in Soroi Secrets.
  const text = element.textContent?.trim().replace(/\s+/g, " ").slice(0, 80);
  return (
    element.getAttribute("aria-label") || text || element.tagName.toLowerCase()
  );
}

const BROWSER_NOISE = /^(Script error|ResizeObserver loop)/;

function install() {
  if (!hasWindow) return;
  window.addEventListener("error", (event) => {
    if (!event.error && BROWSER_NOISE.test(event.message)) return;
    captureException(event.error ?? new Error(event.message));
  });
  window.addEventListener("unhandledrejection", (event) => {
    captureException(event.reason);
  });
  document.addEventListener(
    "click",
    (event) => {
      // An app marks what must stay on the page, like the names of encrypted items.
      if (event.target instanceof Element && event.target.closest("[data-private]")) return;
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
  const loggedFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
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
    if (/\/api\/[\w-]+\/(events|reports|feedback)(\?|$)/.test(url)) {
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
  // Keeps what a runtime or another script put on fetch, such as Bun's preconnect.
  window.fetch = Object.assign(loggedFetch, window.fetch);
  const originalError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    captureConsoleError(args);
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
