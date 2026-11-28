import type { DesignDocument } from "~/features/design/design";
import type { WorldRect } from "~/features/editor/editor-store";
import { Component, Diamond, MousePointerClick } from "lucide-react";
import { classesForNode, generateNodeCode } from "~/features/codegen/codegen";
import { BoxModel } from "~/features/dev-mode/components/BoxModel";
import { ClassChips } from "~/features/dev-mode/components/ClassChips";
import { ColorSpecList } from "~/features/dev-mode/components/ColorSpecList";
import { CopyValue } from "~/features/dev-mode/components/CopyValue";
import { SpecSection } from "~/features/dev-mode/components/SpecSection";
import { TokenSheet } from "~/features/dev-mode/components/TokenSheet";
import {
  boxSpec,
  colorSpecs,
  formatPx,
  typeSpec,
} from "~/features/dev-mode/specs";
import { CopyButton } from "~/ui/CopyButton";

// Dev mode's right panel: specs for the selected layer, each value ready to copy.
export function InspectPanel({
  doc,
  nodeId,
  measured,
}: {
  doc: DesignDocument;
  nodeId: string | undefined;
  measured: WorldRect | null;
}) {
  const node = nodeId
    ? doc.nodes.find((item) => item.id === nodeId)
    : undefined;
  if (!node) {
    return (
      <>
        <div className="text-fg-muted flex items-start gap-2.5 px-4 py-4 text-xs">
          <MousePointerClick className="text-select mt-0.5 size-4 shrink-0" />
          Click any layer to see its colors, type, spacing and code. Hover
          another layer to measure the distance.
        </div>
        <TokenSheet tokens={doc.tokens} />
      </>
    );
  }
  const component =
    node.type === "instance"
      ? doc.nodes.find((item) => item.id === node.props.componentId)
      : node.props.isComponent
        ? node
        : undefined;
  const colors = colorSpecs(doc, node);
  const type = typeSpec(doc, node);
  // The drawn size is the one the code produces, also for hug and fill layers.
  const box = {
    ...boxSpec(node),
    ...(measured ? { width: measured.width, height: measured.height } : {}),
  };
  const classes = classesForNode(doc, node.id);
  const code = generateNodeCode(doc, node.id);

  return (
    <>
      <div className="border-line flex flex-col gap-1 border-b px-4 py-3">
        <span className="text-fg truncate text-sm font-semibold">
          {node.name}
        </span>
        {component ? (
          <span className="text-accent flex items-center gap-1.5 text-xs">
            {node.type === "instance" ? (
              <Diamond className="size-3" />
            ) : (
              <Component className="size-3" />
            )}
            {node.type === "instance"
              ? `Instance of ${component.name}`
              : "Main component"}
          </span>
        ) : (
          <span className="text-fg-subtle text-xs capitalize">{node.type}</span>
        )}
      </div>

      <SpecSection title="Size and spacing">
        <BoxModel box={box} />
        <CopyValue
          label="Width"
          value={formatPx(box.width)}
          display={`${formatPx(box.width)}${box.sizing ? ` · ${box.sizing.w}` : ""}`}
        />
        <CopyValue
          label="Height"
          value={formatPx(box.height)}
          display={`${formatPx(box.height)}${box.sizing ? ` · ${box.sizing.h}` : ""}`}
        />
        {box.direction ? (
          <CopyValue
            label="Layout"
            value={box.direction === "row" ? "flex" : "flex flex-col"}
            display={`${box.direction}, align ${box.align}, ${box.justify}`}
          />
        ) : null}
        {box.gap !== null ? (
          <CopyValue label="Gap" value={formatPx(box.gap)} />
        ) : null}
        {box.radius ? (
          <CopyValue
            label="Radius"
            value={
              typeof box.radius === "number" ? formatPx(box.radius) : box.radius
            }
          />
        ) : null}
        {box.strokeWidth ? (
          <CopyValue label="Border" value={formatPx(box.strokeWidth)} />
        ) : null}
        {box.shadow ? (
          <CopyValue label="Shadow" value={`shadow-${box.shadow}`} />
        ) : null}
        {box.opacity < 1 ? (
          <CopyValue label="Opacity" value={String(box.opacity)} />
        ) : null}
      </SpecSection>

      {colors.length > 0 ? (
        <SpecSection title="Colors">
          <div className="px-1">
            <ColorSpecList colors={colors} />
          </div>
        </SpecSection>
      ) : null}

      {type ? (
        <SpecSection title="Typography">
          {type.textStyle ? (
            <CopyValue
              label="Style"
              value={`text-${type.textStyle}`}
              display={<span className="text-accent">{type.textStyle}</span>}
            />
          ) : null}
          <CopyValue label="Family" value={type.fontFamily} />
          <CopyValue
            label="Size"
            value={formatPx(type.fontSize)}
            display={`${formatPx(type.fontSize)} · ${type.rem}rem`}
          />
          <CopyValue label="Weight" value={String(type.fontWeight)} />
          <CopyValue
            label="Line height"
            value={String(type.lineHeight)}
            display={`${type.lineHeight} · ${formatPx(type.fontSize * type.lineHeight)}`}
          />
          {type.letterSpacing ? (
            <CopyValue label="Tracking" value={`${type.letterSpacing}em`} />
          ) : null}
          {type.overrides.length > 0 ? (
            <p className="text-warn text-2xs px-2 pt-1">
              Set on the layer, not in the style: {type.overrides.join(", ")}.
            </p>
          ) : null}
        </SpecSection>
      ) : null}

      <SpecSection title="Tailwind">
        <ClassChips classes={classes?.all ?? []} />
      </SpecSection>

      {code ? (
        <SpecSection
          title="React"
          action={
            <CopyButton
              value={code.files[0]?.content ?? ""}
              label="Copy React"
            />
          }
        >
          <pre className="text-fg bg-raised/50 text-2xs mx-2 max-h-80 overflow-auto rounded-lg p-2.5 font-mono leading-relaxed">
            {code.files[0]?.content}
          </pre>
        </SpecSection>
      ) : null}
    </>
  );
}
