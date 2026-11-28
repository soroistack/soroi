import type { DocIndex } from "~/features/design/doc-index";
import { DesignThumb } from "~/features/design/components/DesignThumb";
import { instanceOps } from "~/features/editor/edit-ops";
import { useEditorStore } from "~/features/editor/use-editor";

// Components to place, and the project's tokens at a glance.
export function AssetsList({ index }: { index: DocIndex }) {
  const store = useEditorStore();
  const components = [...index.byId.values()].filter(
    (node) => node.props.isComponent,
  );
  const colors = index.tokens.filter((token) => token.kind === "color");

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="flex flex-col gap-2">
        <h2 className="text-fg-subtle text-2xs font-semibold tracking-wide uppercase">
          Components
        </h2>
        {components.length === 0 ? (
          <p className="text-fg-subtle text-xs">
            Select a frame and press Ctrl+Alt+K to make one.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {components.map((component) => (
              <li key={component.id}>
                <button
                  type="button"
                  title={`Place ${component.name}`}
                  className="border-line hover:border-accent/60 bg-board/60 flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors"
                  onClick={() => {
                    const { doc, selection, pageId, viewport } =
                      store.getState();
                    const selected = doc.nodes.find(
                      (node) => node.id === selection[0],
                    );
                    const frame =
                      selected?.type === "frame" && selected.id !== component.id
                        ? selected
                        : null;
                    const target = frame
                      ? {
                          pageId: frame.pageId,
                          parentId: frame.id,
                          x: 16,
                          y: 16,
                        }
                      : {
                          pageId,
                          parentId: null,
                          x: Math.round((500 - viewport.x) / viewport.zoom),
                          y: Math.round((300 - viewport.y) / viewport.zoom),
                        };
                    const { ops, id } = instanceOps(doc, component, target);
                    store.apply(ops, { select: [id] });
                  }}
                >
                  <div className="grid h-14 w-full place-items-center overflow-hidden">
                    <DesignThumb
                      node={component}
                      index={index}
                      maxWidth={96}
                      maxHeight={52}
                    />
                  </div>
                  <span className="text-fg text-2xs w-full truncate text-center">
                    {component.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-fg-subtle text-2xs font-semibold tracking-wide uppercase">
          Colors
        </h2>
        {colors.length === 0 ? (
          <p className="text-fg-subtle text-xs">No color tokens yet.</p>
        ) : (
          <ul className="grid grid-cols-6 gap-1.5">
            {colors.map((token) => (
              <li
                key={token.name}
                title={`$${token.name} ${token.value as string}`}
                className="border-line-strong aspect-square rounded-lg border"
                style={{ background: token.value as string }}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
