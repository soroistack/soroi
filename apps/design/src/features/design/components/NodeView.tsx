import type { ReactNode } from "react";
import type { DesignNode, NodeProps } from "~/features/design/design";
import type { DocIndex } from "~/features/design/doc-index";
import { memo } from "react";
import { LucideIcon } from "~/features/design/components/LucideIcon";
import { resolveColor } from "~/features/design/design";
import { childrenIn } from "~/features/design/doc-index";
import { nodeStyle } from "~/features/design/node-style";

type Overrides = NonNullable<NodeProps["overrides"]>;

export type NodeViewProps = {
  node: DesignNode;
  parent: DesignNode | undefined;
  index: DocIndex;
  // Set inside an instance: the overrides and the instance that owns this subtree.
  overrides?: Overrides;
  instanceId?: string;
  // Editor hooks. The overview leaves them out.
  chrome?: (node: DesignNode) => ReactNode;
  renderText?: (
    node: DesignNode,
    instanceId: string | undefined,
    content: string,
  ) => ReactNode | null;
};

export const NodeView = memo(function NodeView({
  node,
  parent,
  index,
  overrides,
  instanceId,
  chrome,
  renderText,
}: NodeViewProps) {
  if (node.props.hidden) return null;
  const override = overrides?.[node.id];
  const style = nodeStyle(node, parent, index.tokens, override?.fill);
  // Parts of an instance are not layers of their own; they carry the instance id instead.
  const dataProps = instanceId
    ? {
        "data-instance-part": "",
        "data-part-id": node.id,
        "data-part-of": instanceId,
      }
    : { "data-node-id": node.id };
  const ownChrome = instanceId ? null : chrome?.(node);

  if (node.type === "instance") {
    const component = node.props.componentId
      ? index.byId.get(node.props.componentId)
      : undefined;
    if (!component) {
      return (
        <div
          {...dataProps}
          style={{
            ...style,
            background:
              "repeating-linear-gradient(45deg, #f0d6cf 0 6px, transparent 6px 12px)",
          }}
        >
          {ownChrome}
        </div>
      );
    }
    // The instance box takes the component's look and the instance's place and size.
    const box = nodeStyle(
      {
        ...component,
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
        props: { ...component.props, sizing: node.props.sizing },
      },
      parent,
      index.tokens,
    );
    return (
      <div {...dataProps} style={box}>
        {childrenIn(index, component.id).map((child) => (
          <NodeView
            key={child.id}
            node={child}
            parent={component}
            index={index}
            overrides={node.props.overrides ?? {}}
            instanceId={instanceId ?? node.id}
            renderText={renderText}
          />
        ))}
        {ownChrome}
      </div>
    );
  }

  if (node.type === "text") {
    const content = override?.content ?? node.props.content ?? "";
    const editing = renderText?.(node, instanceId, content);
    return (
      <div {...dataProps} style={style}>
        {editing ?? content}
        {ownChrome}
      </div>
    );
  }

  if (node.type === "icon") {
    const color =
      resolveColor(node.props.color, index.tokens) ?? "currentColor";
    return (
      <div {...dataProps} style={{ ...style, color }}>
        {node.props.icon ? (
          <LucideIcon
            name={node.props.icon}
            width="100%"
            height="100%"
            strokeWidth={node.props.strokeWidth ?? 2}
            style={{ display: "block" }}
          />
        ) : null}
        {ownChrome}
      </div>
    );
  }

  if (node.type === "image") {
    return (
      <div {...dataProps} style={{ ...style, overflow: "hidden" }}>
        {node.props.src ? (
          <img
            src={node.props.src}
            alt={node.props.alt ?? ""}
            draggable={false}
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              objectFit: node.props.fit ?? "cover",
              pointerEvents: "none",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background:
                "repeating-conic-gradient(#e6e1d9 0 25%, #f4f1ec 0 50%) 0 0 / 16px 16px",
            }}
          />
        )}
        {ownChrome}
      </div>
    );
  }

  const children = node.type === "frame" ? childrenIn(index, node.id) : [];
  return (
    <div {...dataProps} style={style}>
      {children.map((child) => (
        <NodeView
          key={child.id}
          node={child}
          parent={node}
          index={index}
          overrides={overrides}
          instanceId={instanceId}
          chrome={chrome}
          renderText={renderText}
        />
      ))}
      {ownChrome}
    </div>
  );
});
