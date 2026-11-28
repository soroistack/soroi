import { newNodeId } from "~/features/design/tree";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { useEditorStore } from "~/features/editor/use-editor";

const PRESETS = [
  {
    group: "Phone",
    items: [
      ["iPhone 16", 393, 852],
      ["iPhone 16 Pro Max", 440, 956],
      ["Android compact", 412, 917],
    ],
  },
  {
    group: "Tablet",
    items: [
      ["iPad mini", 744, 1133],
      ["iPad Pro 11", 834, 1194],
    ],
  },
  {
    group: "Desktop",
    items: [
      ["Laptop", 1280, 832],
      ["Desktop", 1440, 1024],
      ["Wide", 1920, 1080],
    ],
  },
] as const;

// Shown while the frame tool is on, like Figma: a click places a frame of that size.
export function FramePresets() {
  const store = useEditorStore();

  function place(name: string, width: number, height: number) {
    const { doc, pageId } = store.getState();
    const roots = doc.nodes.filter(
      (node) => node.pageId === pageId && node.parentId === null,
    );
    // New screens line up to the right of the others.
    const x =
      roots.length > 0
        ? Math.max(...roots.map((node) => node.x + node.width)) + 80
        : 0;
    const y = roots.length > 0 ? Math.min(...roots.map((node) => node.y)) : 0;
    const id = newNodeId();
    store.apply(
      [
        {
          op: "create",
          node: {
            id,
            pageId,
            parentId: null,
            position: roots.length,
            type: "frame",
            name,
            x,
            y,
            width,
            height,
            props: { fill: "#faf8f5", clip: true },
          },
        },
      ],
      { select: [id] },
    );
    store.set({ tool: "move" });
    const zoom = Math.min(1, (window.innerHeight - 160) / height);
    store.motion.animateTo({
      zoom,
      x: window.innerWidth / 2 - (x + width / 2) * zoom,
      y: 80 - y * zoom,
    });
  }

  return (
    <>
      {PRESETS.map((group) => (
        <InspectorSection key={group.group} title={group.group}>
          {group.items.map(([name, width, height]) => (
            <button
              key={name}
              type="button"
              className="hover:bg-raised flex h-8 cursor-pointer items-center justify-between rounded-lg px-2 text-xs"
              onClick={() => place(name, width, height)}
            >
              <span className="text-fg">{name}</span>
              <span className="text-fg-subtle tabular-nums">
                {width} × {height}
              </span>
            </button>
          ))}
        </InspectorSection>
      ))}
    </>
  );
}
