import type {
  SuggestionKeyDownProps,
  SuggestionProps,
} from "@tiptap/suggestion";
import type { ComponentType } from "react";
import { ReactRenderer } from "@tiptap/react";

export interface MenuListProps<T> {
  items: T[];
  index: number;
  onPick: (item: T) => void;
}

// Keeps the highlighted row here, so the menu stays a plain component without a ref.
export function suggestionMenu<T>(Menu: ComponentType<MenuListProps<T>>) {
  return () => {
    let renderer: ReactRenderer<unknown, MenuListProps<T>> | null = null;
    let unmount: (() => void) | null = null;
    let current: SuggestionProps<T, T> | null = null;
    let index = 0;

    function update() {
      renderer?.updateProps({
        items: current?.items ?? [],
        index,
        onPick: (item: T) => current?.command(item),
      });
    }

    return {
      onStart(props: SuggestionProps<T, T>) {
        current = props;
        index = 0;
        renderer = new ReactRenderer(Menu, {
          editor: props.editor,
          // The menu goes to the end of <body>. This puts it above a dialog, which has 50.
          className: "z-60",
          props: { items: props.items, index, onPick: props.command },
        });
        unmount = props.mount(renderer.element);
      },
      onUpdate(props: SuggestionProps<T, T>) {
        current = props;
        index = 0;
        update();
      },
      onKeyDown({ event }: SuggestionKeyDownProps) {
        const count = current?.items.length ?? 0;
        if (event.key === "ArrowDown" && count > 0) {
          index = (index + 1) % count;
          update();
          return true;
        }
        if (event.key === "ArrowUp" && count > 0) {
          index = (index - 1 + count) % count;
          update();
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          const item = current?.items[index];
          if (item) current?.command(item);
          return Boolean(item);
        }
        return false;
      },
      onExit() {
        unmount?.();
        renderer?.destroy();
        renderer = null;
        unmount = null;
        current = null;
      },
    };
  };
}
