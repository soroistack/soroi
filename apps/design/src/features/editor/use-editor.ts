import type { EditorState, EditorStore } from "~/features/editor/editor-store";
import { createContext, useContext, useSyncExternalStore } from "react";

export const EditorContext = createContext<EditorStore | null>(null);

export function useEditorStore() {
  const store = useContext(EditorContext);
  if (!store) throw new Error("useEditorStore needs an EditorContext provider");
  return store;
}

// Re-renders only when the selected slice changes. Return stable values from the selector.
export function useEditor<T>(selector: (state: EditorState) => T) {
  const store = useEditorStore();
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState()),
  );
}
