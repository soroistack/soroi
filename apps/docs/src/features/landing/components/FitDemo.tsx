import type { Editor } from "@tiptap/react";
import type { PageSize } from "~/features/documents/page-setup";
import { lazy, Suspense, useState } from "react";
import { cn } from "@soroi/ui";
import {
  FONT_SIZES,
  PAGE_SIZES,
  pageSizes,
} from "~/features/documents/page-setup";
import { ToolbarSelect } from "~/features/editor/components/ToolbarSelect";
import { notice, NOTICE_SIZE } from "~/features/landing/demo-notice";

const DemoDocument = lazy(() =>
  import("~/features/landing/components/DemoDocument").then((module) => ({
    default: module.DemoDocument,
  })),
);

const field = "bg-raised h-10 px-3";
const document = { id: "notice", body: notice };

// Every line gets the size. The heading stays bigger than the rules.
function resize(editor: Editor, points: number) {
  const heading = editor.state.doc.firstChild?.nodeSize ?? 2;
  editor
    .chain()
    .selectAll()
    .setFontSize(`${points}pt`)
    .setTextSelection({ from: 1, to: heading - 1 })
    .setFontSize(`${Math.round(points * 1.5)}pt`)
    .setTextSelection(1)
    .run();
}

export function FitDemo() {
  const [points, setPoints] = useState(NOTICE_SIZE);
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  return (
    <Suspense fallback={<div className="docs-window docs-fit" />}>
      <DemoDocument
        document={document}
        pageSize={pageSize}
        alwaysPaged
        className="docs-fit"
        bar={(editor, pages) => (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <ToolbarSelect
              label="Font size"
              value={String(points)}
              options={FONT_SIZES.filter((size) => size >= 16).map((size) => ({
                value: String(size),
                label: String(size),
              }))}
              disabled={!editor}
              onChange={(value) => {
                setPoints(Number(value));
                if (editor) resize(editor, Number(value));
              }}
              className={cn(field, "tabular-nums")}
            />
            <ToolbarSelect
              label="Paper size"
              value={pageSize}
              options={PAGE_SIZES.map((size) => ({
                value: size,
                label: pageSizes[size].label,
              }))}
              onChange={(value) => setPageSize(value as PageSize)}
              className={field}
            />
            <p
              aria-live="polite"
              className={cn(
                "rounded-chip ml-auto flex h-10 items-center px-3 font-medium tabular-nums transition-colors duration-200",
                pages === 1 && "bg-accent text-accent-ink",
              )}
            >
              {pages} {pages === 1 ? "page" : "pages"}
            </p>
          </div>
        )}
      />
    </Suspense>
  );
}
