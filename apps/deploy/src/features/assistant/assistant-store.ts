import { useSyncExternalStore } from "react";

// One assistant panel per page. A module-level store lets the top bar and ⌘K open it without a provider.
interface AssistantPanelState {
  open: boolean;
  // A question from ⌘K that the panel sends once it is open.
  pendingPrompt: string | null;
}

let state: AssistantPanelState = { open: false, pendingPrompt: null };
const listeners = new Set<() => void>();
const SERVER_STATE: AssistantPanelState = { open: false, pendingPrompt: null };

function update(next: Partial<AssistantPanelState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setAssistantOpen(open: boolean) {
  if (state.open !== open) update({ open });
}

export function toggleAssistant() {
  update({ open: !state.open });
}

export function askAssistant(prompt: string) {
  update({ open: true, pendingPrompt: prompt });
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
