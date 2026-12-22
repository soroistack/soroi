import type { PickedFile } from "~/features/chat/types";
import type { Draft } from "~/features/messages/format-input";
import { useSyncExternalStore } from "react";

// What people typed and did not send, per channel and per thread. In memory until the app closes.

export type ComposerState = Draft & {
  files: PickedFile[];
  // The message being changed. It takes the field, and the unsent text comes back after it.
  edit: (Draft & { messageId: string }) | null;
  // The app moved the caret, so the field must follow. After that the field leads again.
  caretMoved: boolean;
};

const empty: ComposerState = {
  text: "",
  selection: { start: 0, end: 0 },
  files: [],
  edit: null,
  caretMoved: false,
};

let drafts: Record<string, ComposerState> = {};
const listeners = new Set<() => void>();

export function draftOf(key: string) {
  return drafts[key] ?? empty;
}

function change(key: string, next: Partial<ComposerState>) {
  drafts = { ...drafts, [key]: { ...draftOf(key), ...next } };
  for (const listener of listeners) listener();
}

export function useDraft(key: string) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => draftOf(key),
  );
}

/** The text in the field: the edit when there is one, else the new message. */
export function fieldOf(state: ComposerState): Draft {
  return state.edit ?? state;
}

export function changeField(
  key: string,
  { text, selection }: Draft,
  caretMoved: boolean,
) {
  const { edit } = draftOf(key);
  change(key, {
    caretMoved,
    ...(edit ? { edit: { ...edit, text, selection } } : { text, selection }),
  });
}

export function startEdit(key: string, messageId: string, text: string) {
  const selection = { start: text.length, end: text.length };
  change(key, { edit: { messageId, text, selection }, caretMoved: true });
}

export function stopEdit(key: string) {
  change(key, { edit: null, caretMoved: true });
}

export function setFiles(key: string, files: PickedFile[]) {
  change(key, { files });
}

export function clearDraft(key: string) {
  change(key, empty);
}

export function restoreDraft(key: string, state: ComposerState) {
  change(key, state);
}

export function wipeDrafts() {
  drafts = {};
}
