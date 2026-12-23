import type { PointerEvent } from "react";
import type { Markup, Point } from "~/features/editing/edit-plan";
import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { Download, Redo2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { BASE, INK_COLORS, pageKey } from "~/features/editing/edit-plan";
import { MarkupShape } from "~/features/editor/components/MarkupShape";
import { addMarkup } from "~/features/editor/editor-context";
import { buildPdf, downloadBytes } from "~/features/editor/save-pdf";
import { useEditHistory } from "~/features/editor/use-edit-history";
import { DemoEditor } from "~/features/landing/components/DemoEditor";
import { DemoPage } from "~/features/landing/components/DemoPage";
import { PROMISE, promiseFields } from "~/features/landing/demo-forms";
import { leaseSources } from "~/features/landing/lease";
import promise from "~/features/landing/pages/promise.webp";
import { IconButton } from "~/ui/IconButton";

const sources = {
  [BASE]: {
    ...leaseSources[BASE]!,
    load: async () => (await fetch("/promise.pdf")).arrayBuffer(),
  },
};

const stroke = (id: string, points: Point[]): Markup => ({
  id,
  kind: "ink",
  page: pageKey(BASE, 0),
  points,
  color: INK_COLORS[1]!,
  width: 2,
});

// A form the visitor fills in and signs. The download is written like in the app, by pdf-lib.
export function SignDemo() {
  const { plan, change, undo, redo, canUndo, canRedo } = useEditHistory(1);
  const page = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState<Point[] | null>(null);
  const [busy, setBusy] = useState(false);
  const signed = drawing !== null || plan.markups.length > 0;

  function at(event: PointerEvent): Point {
    const box = page.current!.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * PROMISE.width,
      (1 - (event.clientY - box.top) / box.height) * PROMISE.height,
    ];
  }

  function finish() {
    if (drawing) change(addMarkup(stroke(crypto.randomUUID(), drawing)));
    setDrawing(null);
  }

  async function download() {
    setBusy(true);
    try {
      const { bytes, problems } = await buildPdf(sources, plan);
      for (const problem of problems) toast.warning(problem);
      downloadBytes(bytes, "A promise.pdf");
    } catch {
      toast.error("The PDF could not be made. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="pdf-well rounded-panel flex flex-col items-center gap-4 p-4 sm:p-8">
      <DemoEditor plan={plan} change={change}>
        <div ref={page} className="relative w-full max-w-sm shadow-md">
          <DemoPage size={PROMISE} image={promise} fields={promiseFields}>
            {plan.markups.map((markup) => (
              <MarkupShape key={markup.id} markup={markup} selected={false} />
            ))}
            {drawing ? (
              <MarkupShape markup={stroke("now", drawing)} selected={false} />
            ) : null}
          </DemoPage>
          <div
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              setDrawing([at(event)]);
            }}
            onPointerMove={(event) => {
              if (drawing) setDrawing([...drawing, at(event)]);
            }}
            onPointerUp={finish}
            onPointerCancel={finish}
            className="pdf-sign-here"
          >
            <span data-hidden={signed || undefined}>Sign here</span>
          </div>
        </div>
      </DemoEditor>
      <div className="flex w-full max-w-sm items-center gap-1">
        <IconButton label="Undo" onClick={undo} disabled={!canUndo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo" onClick={redo} disabled={!canRedo}>
          <Redo2 />
        </IconButton>
        <Button
          variant="primary"
          loading={busy}
          onClick={() => void download()}
          className="ml-auto"
        >
          {busy ? null : <Download />}
          Download the PDF
        </Button>
      </div>
    </div>
  );
}
