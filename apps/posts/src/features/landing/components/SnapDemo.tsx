import type { NewNodeKind } from "~/features/designs/editor-ops";
import type { DesignSpec } from "~/features/designs/spec";
import { useRef, useState } from "react";
import { EditorStage } from "~/features/designs/components/EditorStage";
import { EditorToolbar } from "~/features/designs/components/EditorToolbar";
import { FormatSwitch } from "~/features/designs/components/FormatSwitch";
import {
  addNode,
  duplicateNodes,
  removeNodes,
  updateNode,
} from "~/features/designs/editor-ops";
import { withFrames } from "~/features/designs/layout";
import { useMeasuredRects } from "~/features/designs/use-measured-rects";
import { formatById } from "~/features/export/formats";
import { BRAND, bunOnCanvas, pagarTamm } from "~/features/landing/demo-posts";

const lid = bunOnCanvas.nodes.find((node) => node.id === "lid")!;
const lidOff = updateNode(bunOnCanvas, "lid", {
  x: lid.x + 170,
  y: lid.y - 74,
});

// The app's editor canvas. Only saving is left out, so undo lives in this page.
export function SnapDemo() {
  const [steps, setSteps] = useState([lidOff]);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<DesignSpec | null>(null);
  const [previewId, setPreviewId] = useState("main");
  const [selected, setSelected] = useState(["lid"]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const spec = draft ?? steps[step]!;
  const format = formatById(previewId === "main" ? spec.base : previewId);
  const { rects, measure } = useMeasuredRects(canvasRef, format.width);

  function commit(next: DesignSpec) {
    setDraft(null);
    setSteps([...steps.slice(0, step + 1), next]);
    setStep(step + 1);
  }

  function go(to: number) {
    if (!steps[to]) return;
    setStep(to);
    setSelected([]);
    setEditingId(null);
  }

  function add(kind: NewNodeKind) {
    const result = addNode(spec, kind);
    commit(result.spec);
    setSelected([result.id]);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="posts-tools">
        <EditorToolbar
          canUndo={step > 0}
          canRedo={step < steps.length - 1}
          onAdd={add}
          onUndo={() => go(step - 1)}
          onRedo={() => go(step + 1)}
        />
      </div>
      <div className="posts-try">
        <EditorStage
          spec={spec}
          copy={null}
          brand={BRAND}
          language={pagarTamm}
          format={format}
          canvasRef={canvasRef}
          rects={rects}
          measure={measure}
          selected={selected}
          editingId={editingId}
          onSelect={(ids) => {
            setSelected(ids);
            setEditingId(null);
          }}
          onEditStart={(id) => {
            if (spec.nodes.find((node) => node.id === id)?.type !== "text")
              return;
            setSelected([id]);
            setEditingId(id);
          }}
          onEditDone={(id, text) => {
            setEditingId(null);
            commit(updateNode(spec, id, { text }));
          }}
          onFrames={(changes, done) => {
            const next = withFrames(spec, format.id, changes);
            if (done) commit(next);
            else setDraft(next);
          }}
          onDelete={() => {
            commit(removeNodes(spec, selected));
            setSelected([]);
          }}
          onDuplicate={() => {
            const result = duplicateNodes(spec, selected);
            commit(result.spec);
            setSelected(result.ids);
          }}
          onUndo={() => go(step - 1)}
          onRedo={() => go(step + 1)}
        />
      </div>
      <div className="posts-tools mx-auto">
        <FormatSwitch
          value={previewId}
          onChange={(id) => {
            setPreviewId(id);
            setEditingId(null);
          }}
        />
      </div>
    </div>
  );
}
