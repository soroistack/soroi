import { useSyncExternalStore } from "react";

// One assistant panel per page. A module-level store lets the top bar and ⌘K open it without a provider.
interface AssistantPanelState {
  open: boolean;
  // A question from ⌘K that the panel sends once it is open.
  pendingPrompt: string | null;
  // Text for the composer that the person reviews and sends, e.g. the landing page prompt.
  draftPrompt: string | null;
}

let state: AssistantPanelState = {
  open: false,
  pendingPrompt: null,
  draftPrompt: null,
};
const listeners = new Set<() => void>();
const SERVER_STATE: AssistantPanelState = {
  open: false,
  pendingPrompt: null,
  draftPrompt: null,
};

function update(next: Partial<AssistantPanelState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Closing the panel drops a draft the person did not send.
export function setAssistantOpen(open: boolean) {
  if (state.open !== open) {
    update(open ? { open } : { open, draftPrompt: null });
  }
}

export function toggleAssistant() {
  setAssistantOpen(!state.open);
}

export function askAssistant(prompt: string) {
  update({ open: true, pendingPrompt: prompt });
}

export function prefillAssistant(prompt: string) {
  update({ open: true, draftPrompt: prompt });
}

export function readDraftPrompt() {
  return state.draftPrompt;
}

export function clearDraftPrompt() {
  if (state.draftPrompt !== null) update({ draftPrompt: null });
}

export function takePendingPrompt() {
  const prompt = state.pendingPrompt;
  if (prompt !== null) update({ pendingPrompt: null });
  return prompt;
}

export function useAssistantPanel() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );
}
