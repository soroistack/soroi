// Before an app sends the person to Account's /reauth, it remembers the action they took.
// Back on the same page, the app runs that action once, so they do not click it again.
// sessionStorage keeps it to this tab and this app's origin.

const KEY = "soroi.reauth.resume";
// Account's check is valid for 15 minutes. An older entry is a reauth the person gave up on.
const MAX_AGE_MS = 15 * 60_000;

interface Entry {
  action: string;
  input: unknown;
  page: string;
  at: number;
}

function pageOf(href: string) {
  const url = new URL(href);
  return url.origin + url.pathname + url.search;
}

function storage() {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberForReauth(
  action: string,
  input?: unknown,
  backTo = window.location.href,
) {
  const entry: Entry = {
    action,
    input: input ?? null,
    page: pageOf(backTo),
    at: Date.now(),
  };
  try {
    storage()?.setItem(KEY, JSON.stringify(entry));
  } catch {
    // Private mode or a full storage: the person clicks the action again.
  }
}

function cameWithBackButton() {
  const [navigation] = performance.getEntriesByType("navigation");
  return (navigation as PerformanceNavigationTiming | undefined)?.type === "back_forward";
}

// Returns the input of `action` and forgets it, when the person came back to the same page.
// The Back button means they gave up on the check: running the action would send them there again.
// `matches` picks one of several components that run the same action, e.g. one row of a list.
export function takeAfterReauth<T = unknown>(
  action: string,
  matches: (input: T) => boolean = () => true,
): { input: T } | null {
  const store = storage();
  const raw = store?.getItem(KEY);
  if (!store || !raw) return null;
  let entry: Entry;
  try {
    entry = JSON.parse(raw) as Entry;
  } catch {
    store.removeItem(KEY);
    return null;
  }
  if (Date.now() - entry.at > MAX_AGE_MS || cameWithBackButton()) {
    store.removeItem(KEY);
    return null;
  }
  if (
    entry.action !== action ||
    entry.page !== pageOf(window.location.href) ||
    !matches(entry.input as T)
  ) {
    return null;
  }
  store.removeItem(KEY);
  return { input: entry.input as T };
}
