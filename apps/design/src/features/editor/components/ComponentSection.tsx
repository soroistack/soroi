import type { DesignDocument, DesignNode } from "~/features/design/design";
import { Component, Unlink } from "lucide-react";
import { childrenOf } from "~/features/design/tree";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import {
  detachInstanceOps,
  makeComponentOps,
} from "~/features/editor/edit-ops";
import {
  inspectorInput,
  inspectorLabel,
} from "~/features/editor/inspector-classes";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";
import { Button } from "~/ui/Button";

function textsOf(doc: DesignDocument, root: DesignNode): DesignNode[] {
  return childrenOf(doc.nodes, root.id).flatMap((child) =>
    child.type === "text"
      ? [child]
      : child.type === "frame"
        ? textsOf(doc, child)
        : [],
  );
}

export function ComponentSection({
  node,
  doc,
}: {
  node: DesignNode;
  doc: DesignDocument;
}) {
  const store = useEditorStore();

  if (node.type === "instance") {
    const component = doc.nodes.find(
      (item) => item.id === node.props.componentId,
    );
    return (
      <InspectorSection title="Instance">
        {component ? (
          <>
            <button
              type="button"
              className="text-accent flex cursor-pointer items-center gap-1.5 text-xs hover:underline"
              onClick={() =>
                store.set({
                  selection: [component.id],
                  pageId: component.pageId,
                })
              }
            >
              <Component className="size-3.5" />
              {component.name}
            </button>
            {textsOf(doc, component).map((text) => (
              <label key={text.id} className="flex flex-col gap-1">
                <span className={inspectorLabel}>{text.name}</span>
                <input
                  key={
                    node.props.overrides?.[text.id]?.content ??
                    text.props.content
                  }
                  className={inspectorInput}
                  defaultValue={
                    node.props.overrides?.[text.id]?.content ??
                    text.props.content ??
                    ""
                  }
                  onBlur={(event) => {
                    const value = event.currentTarget.value;
                    const overrides = { ...node.props.overrides };
                    if (value === text.props.content) delete overrides[text.id];
                    else
                      overrides[text.id] = {
                        ...overrides[text.id],
                        content: value,
                      };
                    updateProps(store, node, {
                      overrides:
                        Object.keys(overrides).length > 0
                          ? overrides
                          : undefined,
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
              </label>
            ))}
          </>
        ) : (
          <p className="text-fg-muted text-xs">
            The main component was deleted.
          </p>
        )}
        <Button
          size="sm"
          onClick={() => {
            const result = detachInstanceOps(doc, node.id);
            if (result) store.apply(result.ops, { select: [result.rootId] });
          }}
        >
          <Unlink />
          Detach instance
        </Button>
      </InspectorSection>
    );
  }

  if (node.props.isComponent) {
    const instances = doc.nodes.filter(
      (item) => item.props.componentId === node.id,
    ).length;
    return (
      <InspectorSection title="Main component">
        <p className="text-fg-muted text-xs">
          {instances === 1 ? "1 instance" : `${instances} instances`}. Text
          layers become props in the React code.
        </p>
        <textarea
          key={node.props.description}
          aria-label="Component description"
          placeholder="What it is for. AI reads this through MCP."
          rows={2}
          defaultValue={node.props.description ?? ""}
          className={`${inspectorInput} h-auto resize-y py-1.5`}
          onBlur={(event) =>
            updateProps(store, node, {
              description: event.currentTarget.value.trim() || undefined,
            })
          }
        />
      </InspectorSection>
    );
  }

  return (
    <InspectorSection title="Component">
      <Button
        size="sm"
        onClick={() => {
          const result = makeComponentOps(doc, [node.id]);
          if (result) store.apply(result.ops, { select: [result.componentId] });
        }}
      >
        <Component />
        Create component
      </Button>
    </InspectorSection>
  );
}
