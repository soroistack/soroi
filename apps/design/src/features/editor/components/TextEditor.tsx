import type { DesignNode } from "~/features/design/design";
import { useEditorStore } from "~/features/editor/use-editor";

// Edits a text layer in place. It commits on blur; Escape leaves without losing the text.
// Inside an instance it writes an override, so the main component stays as it is.
export function TextEditor({
  node,
  instanceId,
  initial,
}: {
  node: DesignNode;
  instanceId?: string;
  initial: string;
}) {
  const store = useEditorStore();

  function commit(value: string) {
    store.set({ editingTextId: null });
    if (value === initial) return;
    if (instanceId) {
      const instance = store
        .getState()
        .doc.nodes.find((item) => item.id === instanceId);
      if (!instance) return;
      const overrides = { ...instance.props.overrides };
      if (value === node.props.content) delete overrides[node.id];
      else overrides[node.id] = { ...overrides[node.id], content: value };
      store.apply([
        {
          op: "update",
          id: instance.id,
          patch: { props: { ...instance.props, overrides } },
        },
      ]);
      return;
    }
    // Text layers keep the content as their name until someone renames them, like in Figma.
    const autoNamed = node.name === (initial.slice(0, 40) || "Text");
    store.apply([
      {
        op: "update",
        id: node.id,
        patch: {
          props: { ...node.props, content: value },
          ...(autoNamed ? { name: value.slice(0, 40) || "Text" } : {}),
        },
      },
    ]);
  }

  return (
    <span
      data-text-editor=""
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      className="block min-w-1 outline-none"
      style={{ boxShadow: "0 0 0 calc(1.5px / var(--zoom)) var(--select)" }}
      ref={(element) => {
        if (!element || element.dataset.ready) return;
        element.dataset.ready = "1";
        // The click that opened the editor still moves focus when it ends, so focus waits a frame.
        requestAnimationFrame(() => {
          element.focus();
          const range = document.createRange();
          range.selectNodeContents(element);
          window.getSelection()?.removeAllRanges();
          window.getSelection()?.addRange(range);
        });
      }}
      onBlur={(event) => commit(event.currentTarget.innerText)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") event.currentTarget.blur();
      }}
    >
      {initial}
    </span>
  );
}
