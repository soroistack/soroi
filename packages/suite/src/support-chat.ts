import { appUrl } from "./urls";

// "Ask a question" in every Soroi app opens the chat widget of Soroi's own inbox in Soroi Support.
// Bug reports and ideas go to Soroi Issues instead (telemetry.ts).
// The inbox key is public: it sits in the widget's script tag. Empty until the inbox exists on
// support.soroi.dev; until then the menu item stays hidden.
const SOROI_INBOX_KEY = "";

const viteEnv = import.meta.env as { VITE_SOROI_SUPPORT_KEY?: string } | undefined;

// Only the apps on soroi.dev ask Soroi. Local dev and self-hosted copies show nothing,
// unless VITE_SOROI_SUPPORT_KEY is set for a local test.
function inboxKey(domain: string) {
  return viteEnv?.VITE_SOROI_SUPPORT_KEY || (domain === "soroi.dev" ? SOROI_INBOX_KEY : "");
}

export function canAskQuestions(domain: string) {
  return Boolean(inboxKey(domain));
}

type SupportWidget = {
  open: () => void;
  identify: (person: { email?: string; name?: string }) => void;
};

/** Loads the widget once, without its corner button, and opens it for the signed-in person. */
export function openSupportChat(domain: string, person?: { email?: string; name?: string | null }) {
  const key = inboxKey(domain);
  if (!key) return;
  const who = { email: person?.email, name: person?.name ?? undefined };
  const loaded = (globalThis as { SoroiSupport?: SupportWidget }).SoroiSupport;
  if (loaded) {
    loaded.identify(who);
    loaded.open();
    return;
  }
  const script = document.createElement("script");
  script.src = appUrl("support", domain, "/widget.js");
  script.dataset.key = key;
  script.dataset.mode = "none";
  if (who.email) script.dataset.email = who.email;
  if (who.name) script.dataset.name = who.name;
  script.onload = () => (globalThis as { SoroiSupport?: SupportWidget }).SoroiSupport?.open();
  document.body.appendChild(script);
}
