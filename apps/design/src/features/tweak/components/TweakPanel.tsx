import type { Tweak } from "~/features/tweak/use-tweak";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowRight,
  ChevronRight,
  MoveDown,
  MoveUp,
  Pencil,
  Trash2,
} from "lucide-react";
import { NumberField } from "~/features/tweak/components/NumberField";
import { PanelSection } from "~/features/tweak/components/PanelSection";
import { Segmented } from "~/features/tweak/components/Segmented";
import { SpacingRow } from "~/features/tweak/components/SpacingRow";
import { TextValueField } from "~/features/tweak/components/TextValueField";
import {
  ancestorsOf,
  boxOf,
  describe,
  hasEditableText,
} from "~/features/tweak/tweak-dom";
import { Button } from "~/ui/Button";
import { Kbd } from "~/ui/Kbd";

const JUSTIFY = [
  { value: "flex-start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "flex-end", label: "End" },
  { value: "space-between", label: "Between" },
] as const;

const ALIGN = [
  { value: "flex-start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "flex-end", label: "End" },
  { value: "stretch", label: "Stretch" },
] as const;

function normalize(value: string) {
  if (value === "start" || value === "normal") return "flex-start";
  if (value === "end") return "flex-end";
  return value;
}

// The inspector of the selected element: spacing, alignment, text and size.
export function TweakPanel({ tweak }: { tweak: Tweak }) {
  const element = tweak.selected?.isConnected ? tweak.selected : null;
  if (!element) {
    return (
      <div className="text-fg-muted text-caption flex flex-col gap-3 p-4">
        <p className="text-fg text-sm font-medium">
          Fix the small things by hand
        </p>
        <ul className="flex flex-col gap-2">
          <li>
            Click an element to select it. Drag it to move it among its
            neighbours.
          </li>
          <li>
            Drag the green grips for padding, orange for margin, pink for gaps.
          </li>
          <li>Double-click text to edit it.</li>
        </ul>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
          <dt>
            <Kbd>Esc</Kbd>
          </dt>
          <dd>Select the parent</dd>
          <dt>
            <Kbd>Alt ↑ ↓</Kbd>
          </dt>
          <dd>Move earlier or later</dd>
          <dt>
            <Kbd>Del</Kbd>
          </dt>
          <dd>Delete</dd>
          <dt>
            <Kbd>Ctrl Z</Kbd>
          </dt>
          <dd>Undo</dd>
        </dl>
      </div>
    );
  }

  const view = element.ownerDocument.defaultView!;
  const computed = view.getComputedStyle(element);
  const box = boxOf(element);
  const parent = element.parentElement;
  const parentBox = parent ? boxOf(parent) : null;
  const container = box.isFlex || box.isGrid;
  const inLayout = parentBox && (parentBox.isFlex || parentBox.isGrid);
  const chain = ancestorsOf(element).slice(-4);
  const text = hasEditableText(element);

  return (
    <div className="flex flex-col pb-4">
      <nav
        aria-label="Selected element"
        className="flex flex-wrap items-center gap-0.5 px-4 pt-4 pb-1"
      >
        {chain.map((item, index) => (
          <span key={index} className="flex items-center gap-0.5">
            {index > 0 ? (
              <ChevronRight className="text-fg-subtle size-3" />
            ) : null}
            <button
              type="button"
              onClick={() => tweak.select(item)}
              className={
                item === element
                  ? "text-fg text-2xs bg-raised rounded-sm px-1 font-mono"
                  : "text-fg-subtle hover:text-fg text-2xs cursor-pointer rounded-sm px-1 font-mono"
              }
            >
              {describe(item).split(" ")[0]}
            </button>
          </span>
        ))}
      </nav>

      <PanelSection title="Padding">
        <SpacingRow tweak={tweak} kind="padding" values={box.padding} />
      </PanelSection>
      <PanelSection title="Margin">
        <SpacingRow tweak={tweak} kind="margin" values={box.margin} />
      </PanelSection>

      {container ? (
        <PanelSection title={box.isGrid ? "Grid" : "Stack"}>
          {box.isFlex ? (
            <Segmented
              label="Direction"
              value={box.direction}
              options={[
                { value: "row", label: "Side by side", icon: <ArrowRight /> },
                { value: "column", label: "Stacked", icon: <ArrowDown /> },
              ]}
              onChange={(value) =>
                tweak.style({ "flex-direction": value }, "Change direction")
              }
            />
          ) : null}
          <div className="grid grid-cols-2 gap-1">
            <NumberField
              label="Row gap"
              short="↕"
              value={box.rowGap}
              onCommit={(value) =>
                tweak.style({ "row-gap": `${value}px` }, "Change gap")
              }
            />
            <NumberField
              label="Column gap"
              short="↔"
              value={box.columnGap}
              onCommit={(value) =>
                tweak.style({ "column-gap": `${value}px` }, "Change gap")
              }
            />
          </div>
          <Segmented
            label="Distribute"
            value={normalize(computed.justifyContent)}
            options={[...JUSTIFY]}
            onChange={(value) =>
              tweak.style({ "justify-content": value }, "Change alignment")
            }
          />
          <Segmented
            label="Align items"
            value={normalize(computed.alignItems)}
            options={[...ALIGN]}
            onChange={(value) =>
              tweak.style({ "align-items": value }, "Change alignment")
            }
          />
        </PanelSection>
      ) : null}

      {inLayout ? (
        <PanelSection title="Align in parent">
          <Segmented
            label="Align self"
            value={
              normalize(
                computed.alignSelf === "auto" ? "" : computed.alignSelf,
              ) || null
            }
            options={[...ALIGN]}
            onChange={(value) =>
              tweak.style({ "align-self": value }, "Change alignment")
            }
          />
        </PanelSection>
      ) : (
        <PanelSection title="Align in parent">
          <Segmented
            label="Place the block"
            value={
              computed.marginLeft === computed.marginRight &&
              Number.parseFloat(computed.marginLeft) > 0
                ? "center"
                : null
            }
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Center" },
              { value: "right", label: "Right" },
            ]}
            onChange={(value) =>
              tweak.style(
                {
                  "margin-left": value === "left" ? "0px" : "auto",
                  "margin-right": value === "right" ? "0px" : "auto",
                },
                "Place block",
              )
            }
          />
        </PanelSection>
      )}

      {text ? (
        <PanelSection title="Text">
          <Segmented
            label="Text align"
            value={
              computed.textAlign === "start"
                ? "left"
                : computed.textAlign === "end"
                  ? "right"
                  : computed.textAlign
            }
            options={[
              { value: "left", label: "Left", icon: <AlignLeft /> },
              { value: "center", label: "Center", icon: <AlignCenter /> },
              { value: "right", label: "Right", icon: <AlignRight /> },
            ]}
            onChange={(value) =>
              tweak.style({ "text-align": value }, "Align text")
            }
          />
          <div className="grid grid-cols-2 gap-1">
            <NumberField
              label="Size"
              short="S"
              value={Number.parseFloat(computed.fontSize)}
              onCommit={(value) =>
                tweak.style({ "font-size": `${value}px` }, "Change text size")
              }
            />
            <NumberField
              label="Line height"
              short="LH"
              value={
                computed.lineHeight === "normal"
                  ? Math.round(Number.parseFloat(computed.fontSize) * 1.2)
                  : Number.parseFloat(computed.lineHeight)
              }
              onCommit={(value) =>
                tweak.style(
                  { "line-height": `${value}px` },
                  "Change line height",
                )
              }
            />
          </div>
        </PanelSection>
      ) : null}

      <PanelSection title="Size">
        <div className="grid grid-cols-2 gap-1">
          <TextValueField
            label="W"
            value={element.style.getPropertyValue("width")}
            placeholder={`${Math.round(box.rect.w)}`}
            onCommit={(value) => tweak.style({ width: value }, "Change width")}
          />
          <TextValueField
            label="Max"
            value={element.style.getPropertyValue("max-width")}
            placeholder={
              computed.maxWidth === "none" ? "none" : computed.maxWidth
            }
            onCommit={(value) =>
              tweak.style({ "max-width": value }, "Change max width")
            }
          />
        </div>
      </PanelSection>

      <div className="flex flex-wrap gap-1.5 px-4 pt-2">
        {text ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => tweak.editText(element)}
          >
            <Pencil />
            Edit text
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          title="Move earlier (Alt+Up)"
          onClick={() => tweak.moveBy(-1)}
        >
          <MoveUp />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title="Move later (Alt+Down)"
          onClick={() => tweak.moveBy(1)}
        >
          <MoveDown />
        </Button>
        {element.tagName !== "BODY" ? (
          <Button
            size="sm"
            variant="ghost"
            title="Delete (Del)"
            onClick={tweak.remove}
          >
            <Trash2 />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
