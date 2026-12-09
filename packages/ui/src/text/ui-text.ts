import { createContext, useContext } from "react";

// Words the shared shell and pages show. Apps with translations pass their own through
// UiTextProvider; the rest get these English ones. Keys must stay stable: apps map them.
export const UI_TEXT = {
  switchApp: "Switch app",
  switchAppShortcut: "Switch app (⌘K)",
  switchTo: "Switch to…",
  noAppMatches: "No app matches.",
  youAreHere: "You are here",
  soroiApps: "Soroi apps",
  accountSettings: "Account settings",
  signOut: "Sign out",
  yourMenu: "Your menu",
  reportBug: "Report a bug",
  askQuestion: "Ask a question",
  reportThanks: "Thank you",
  reportReceived: "We got your report and will look at it.",
  close: "Close",
  cancel: "Cancel",
  reportWhatWentWrong: "What went wrong?",
  reportPlaceholder: "What did you do, what did you expect, and what happened?",
  reportEmail: "Email for a reply (optional)",
  reportFailed: "The report did not go through. Try again in a minute.",
  reportSend: "Send report",
  couldNotSwitch: "Could not switch",
  workspace: "Workspace",
  workspaces: "Workspaces",
  switchToWorkspace: "Switch to {name}",
  itemsInWorkspace: "{items} in {name}",
  managePeople: "Manage people",
  newWorkspace: "New workspace",
  notFoundTitle: "No such page",
  notFoundDescription: "The link may be old, or the page has moved.",
  notFoundMissing:
    "It may have been deleted, or it belongs to another workspace.",
  errorTitle: "This page did not load",
  tryAgain: "Try again",
  errorText:
    "{app} could not load this page. Your data is safe. Try again in a moment.",
};

export type UiText = typeof UI_TEXT;

export const UiTextContext = createContext<UiText>(UI_TEXT);

export function useUiText() {
  return useContext(UiTextContext);
}

// Puts values into "{name}" slots.
export function fillUiText(text: string, values: Record<string, string>) {
  return text.replace(
    /\{(\w+)\}/g,
    (slot, name: string) => values[name] ?? slot,
  );
}
