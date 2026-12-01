import type { CopyInput } from "~/features/copies/copy";
import type { NewNodeKind } from "~/features/designs/editor-ops";
import type { Alignment } from "~/features/designs/snap";
import type { DesignNode, DesignSpec, Frame } from "~/features/designs/spec";
import { useRef, useState } from "react";
import { Button, ConfirmButton, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { editableBind, withBoundText } from "~/features/designs/bind";
import { ArrangePanel } from "~/features/designs/components/ArrangePanel";
import { DesignPanel } from "~/features/designs/components/DesignPanel";
import { EditorStage } from "~/features/designs/components/EditorStage";
import { EditorToolbar } from "~/features/designs/components/EditorToolbar";
import { LayerList } from "~/features/designs/components/LayerList";
import { NodePanel } from "~/features/designs/components/NodePanel";
import {
  addNode,
  duplicateNodes,
  moveLayer,
  removeNodes,
  updateNode,
} from "~/features/designs/editor-ops";
import {
  framesFor,
  resetSize,
  sizeState,
  withFrames,
} from "~/features/designs/layout";
import { align, distribute } from "~/features/designs/snap";
import { designSpecSchema } from "~/features/designs/spec";
import { useEditorSave } from "~/features/designs/use-editor-save";
import { useMeasuredRects } from "~/features/designs/use-measured-rects";
import { FORMATS, formatById } from "~/features/export/formats";
import { usePick } from "~/features/posts/use-pick";
import { usePost } from "~/features/posts/use-post";
import { useTRPC } from "~/platform/trpc-client";

const HISTORY = 60;

function colorsIn(spec: DesignSpec) {
  return [
    spec.background,
    ...spec.nodes.flatMap((node) =>
      node.type === "text"
        ? [node.color, node.line2Color]
        : [node.fill, node.stroke],
    ),
  ].filter((color): color is string => Boolean(color));
}

// Edits one design on an open canvas. The draft lives here with its undo history; changes save
// shortly after the last one.
export function DesignEditor() {
  const { postId, designId } = useParams({
    from: "/_app/p/$postId/d/$designId",
  });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data } = usePost(postId);
  const saved = data.designs.find((item) => item.id === designId);
  const savedCopy =
    data.copies.find((item) => item.id === data.post.pickedCopyId) ??
    data.copies[0] ??
    null;
  // Drafts start from the server once. The poll does not overwrite what you are editing.
  const [spec, setSpec] = useState<DesignSpec | null>(saved?.spec ?? null);
  const [copy, setCopy] = useState<CopyInput | null>(savedCopy);
  const [formatId, setFormatId] = useState(
    saved?.spec.base ?? "instagram-portrait",
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [past, setPast] = useState<DesignSpec[]>([]);
  const [future, setFuture] = useState<DesignSpec[]>([]);
  // The spec when a drag started, so the whole drag is one undo step.
  const dragStart = useRef<DesignSpec | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const format = formatById(formatId);
  const { rects, measure } = useMeasuredRects(canvasRef, format.width);
  const save = useEditorSave(postId, designId);
  const pick = usePick(postId);
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.posts.get.queryKey({ postId }),
    });
  const duplicate = useMutation(
    trpc.posts.duplicateDesign.mutationOptions({
      onSuccess: async ({ id }) => {
        await refresh();
        toast.success("Copied. You are editing the copy now.");
        void navigate({
          to: "/p/$postId/d/$designId",
          params: { postId, designId: id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.posts.deleteDesign.mutationOptions({
      onSuccess: async () => {
        await refresh();
        void navigate({ to: "/p/$postId", params: { postId } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const saveType = useMutation(
    trpc.postTypes.save.mutationOptions({
      onSuccess: () => toast.success("Saved as a post type."),
      onError: (error) => toast.error(error.message),
    }),
  );

  if (!saved || !spec) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-3 px-4 py-10 sm:px-8">
        <p className="font-medium">This design was deleted.</p>
        <Link to="/p/$postId" params={{ postId }} className="text-sm underline">
          Back to the designs
        </Link>
      </div>
    );
  }

  const frames = framesFor(spec, format);
  const picked = data.post.pickedDesignId === designId;
  const palette = colorsIn(spec);
  const language = data.language;

  // One undo step and a save, unless the draft is not valid yet (a half-typed color).
  function commit(next: DesignSpec, before: DesignSpec = spec!) {
    setPast((list) => [...list, before].slice(-HISTORY));
    setFuture([]);
    setSpec(next);
    if (designSpecSchema.safeParse(next).success) save.saveSpec(next);
  }

  function onFrames(changes: Record<string, Frame>, done: boolean) {
    if (!done) {
      dragStart.current ??= spec;
      setSpec((current) =>
        current ? withFrames(current, format.id, changes) : current,
      );
      return;
    }
    const before = dragStart.current ?? spec!;
    dragStart.current = null;
    commit(withFrames(spec!, format.id, changes), before);
  }

  function undo() {
    const previous = past.at(-1);
    if (!previous) return;
    setPast((list) => list.slice(0, -1));
    setFuture((list) => [spec!, ...list]);
    setSpec(previous);
    save.saveSpec(previous);
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture((list) => list.slice(1));
    setPast((list) => [...list, spec!]);
    setSpec(next);
    save.saveSpec(next);
  }

  function changeCopy(next: CopyInput) {
    setCopy(next);
    if (savedCopy) save.saveCopy(savedCopy.id, next);
  }

  // Bound text goes to the copy; brand and footer cannot change here; the rest is the element's.
  function setText(id: string, text: string) {
    const node = spec!.nodes.find((item) => item.id === id);
    if (!node || node.type !== "text") return;
    if (node.bind && copy && editableBind(node.bind)) {
      changeCopy(withBoundText(copy, node.bind, text));
      return;
    }
    if (!node.bind || !copy) commit(updateNode(spec!, id, { text }));
  }

  function startEdit(id: string) {
    const node = spec!.nodes.find((item) => item.id === id);
    if (node?.type !== "text" || !editableBind(node.bind)) return;
    setSelected([id]);
    setEditingId(id);
  }

  function add(kind: NewNodeKind) {
    const result = addNode(spec!, kind);
    commit(result.spec);
    setSelected([result.id]);
  }

  function removeSelected() {
    commit(removeNodes(spec!, selected));
    setSelected([]);
  }

  function duplicateSelected() {
    const result = duplicateNodes(spec!, selected);
    commit(result.spec);
    setSelected(result.ids);
  }

  // Lines up or spaces elements by where they really are on the page.
  function arrange(
    apply: (
      rects: { id: string; x: number; y: number; w: number; h: number }[],
    ) => { x: number; y: number }[],
  ) {
    const measured = measure();
    const items = selected
      .map((id) => ({ id, ...measured[id]! }))
      .filter((item) => Number.isFinite(item.x));
    const placed = apply(items);
    commit(
      withFrames(
        spec!,
        format.id,
        Object.fromEntries(
          items.map((item, i) => {
            const frame = frames[item.id]!;
            const target = placed[i]!;
            return [
              item.id,
              {
                ...frame,
                x: frame.x + target.x - item.x,
                y: frame.y + target.y - item.y,
              },
            ];
          }),
        ),
      ),
    );
  }

  const single =
    selected.length === 1
      ? spec.nodes.find((node) => node.id === selected[0])
      : undefined;
  const state = sizeState(spec, format.id);

  return (
    <div className="flex w-full flex-col gap-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/p/$postId"
            params={{ postId }}
            className="text-fg-subtle hover:text-fg text-caption flex items-center gap-1"
          >
            <ArrowLeft className="size-3.5" />
            All designs
          </Link>
          <EditorToolbar
            canUndo={past.length > 0}
            canRedo={future.length > 0}
            onAdd={add}
            onUndo={undo}
            onRedo={redo}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-fg-subtle text-caption" role="status">
            {save.saving ? "Saving…" : "Saved"}
          </span>
          <select
            value={formatId}
            onChange={(event) => {
              setFormatId(event.target.value);
              setEditingId(null);
            }}
            aria-label="Size"
            className={cn(inputClasses, "h-9 w-64")}
          >
            {FORMATS.map((item) => {
              const itemState = sizeState(spec, item.id);
              return (
                <option key={item.id} value={item.id}>
                  {item.name} {item.width}×{item.height}
                  {itemState === "main"
                    ? " · main"
                    : itemState === "adjusted"
                      ? " · adjusted"
                      : " · auto"}
                </option>
              );
            })}
          </select>
          <Button
            size="sm"
            variant={picked ? "secondary" : "primary"}
            disabled={picked}
            onClick={() => pick({ designId })}
          >
            <Check />
            {picked ? "Picked" : "Pick this design"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            loading={duplicate.isPending}
            onClick={() => duplicate.mutate({ postId, designId })}
          >
            <Copy />
            Duplicate design
          </Button>
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Delete for good"
            onConfirm={() => remove.mutate({ postId, designId })}
          >
            Delete design
          </ConfirmButton>
        </div>
      </div>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <aside className="flex w-full shrink-0 flex-col gap-2 lg:w-52">
          <h2 className="text-fg-subtle text-caption px-2">Layers</h2>
          <LayerList
            nodes={spec.nodes}
            selected={selected}
            onSelect={(id, more) =>
              setSelected((list) =>
                more
                  ? list.includes(id)
                    ? list.filter((item) => item !== id)
                    : [...list, id]
                  : [id],
              )
            }
            onToggleHidden={(id) => {
              const node = spec.nodes.find((item) => item.id === id);
              if (node) commit(updateNode(spec, id, { hidden: !node.hidden }));
            }}
          />
        </aside>
        <div className="min-w-0 flex-1">
          <EditorStage
            spec={spec}
            copy={copy}
            brand={data.post.brand}
            language={language}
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
            onEditStart={startEdit}
            onEditDone={(id, text) => {
              setEditingId(null);
              setText(id, text);
            }}
            onFrames={onFrames}
            onDelete={removeSelected}
            onDuplicate={duplicateSelected}
            onUndo={undo}
            onRedo={redo}
          />
          <p className="text-fg-subtle text-caption mt-3 text-center">
            Drag to move, it snaps to edges, centers and equal gaps (hold Alt to
            move freely). Click a gap number to set it. Double-click text to
            type.
          </p>
        </div>
        <aside className="rounded-panel border-line bg-surface flex w-full shrink-0 flex-col gap-4 border p-4 lg:w-80">
          {single ? (
            <NodePanel
              key={single.id}
              node={single}
              frame={frames[single.id]!}
              sizeName={format.name}
              copy={copy}
              brand={data.post.brand}
              language={language}
              palette={palette}
              onNode={(patch: Partial<DesignNode>) =>
                commit(updateNode(spec, single.id, patch))
              }
              onFrame={(frame) => onFrames({ [single.id]: frame }, true)}
              onText={(text) => setText(single.id, text)}
              onLayer={(step) => commit(moveLayer(spec, single.id, step))}
              onDuplicate={duplicateSelected}
              onDelete={removeSelected}
            />
          ) : selected.length > 1 ? (
            <ArrangePanel
              count={selected.length}
              onAlign={(to: Alignment) =>
                arrange((items) =>
                  align(items, to, { w: format.width, h: format.height }),
                )
              }
              onDistribute={(axis) =>
                arrange((items) => distribute(items, axis))
              }
              onDuplicate={duplicateSelected}
              onDelete={removeSelected}
            />
          ) : (
            <DesignPanel
              spec={spec}
              language={language}
              palette={palette}
              sizeName={format.name}
              state={state}
              savingType={saveType.isPending}
              onChange={(next) => commit(next)}
              onResetSize={() => commit(resetSize(spec, format.id))}
              onSaveType={(name) =>
                saveType.mutate({
                  name,
                  languageId: data.post.languageId,
                  spec,
                })
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}
