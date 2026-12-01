import type { CopyInput } from "~/features/copies/copy";
import type { BlockAdjust, BlockId } from "~/features/designs/adjust";
import type { DesignSpec } from "~/features/designs/spec";
import { useState } from "react";
import { Button, ConfirmButton, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { blockAdjust, withBlock } from "~/features/designs/adjust";
import { BlockList } from "~/features/designs/components/BlockList";
import { BlockPanel } from "~/features/designs/components/BlockPanel";
import { DesignPanel } from "~/features/designs/components/DesignPanel";
import { EditorStage } from "~/features/designs/components/EditorStage";
import { blocksFor } from "~/features/designs/editor-blocks";
import { designSpecSchema } from "~/features/designs/spec";
import { useEditorSave } from "~/features/designs/use-editor-save";
import { FORMATS, formatById } from "~/features/export/formats";
import { usePick } from "~/features/posts/use-pick";
import { usePost } from "~/features/posts/use-post";
import { useTRPC } from "~/platform/trpc-client";

// Edits one design by hand. The draft lives here; changes save shortly after the last one.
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
  const [formatId, setFormatId] = useState("instagram-portrait");
  const [scope, setScope] = useState("all");
  const [selected, setSelected] = useState<BlockId | null>(null);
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

  const format = formatById(formatId);
  const blocks = blocksFor(spec, copy);
  const formatScope = scope === "all" ? undefined : scope;
  const picked = data.post.pickedDesignId === designId;

  // Invalid drafts (a half-typed color) stay local and save once they are valid.
  function changeSpec(next: DesignSpec, persist = true) {
    setSpec(next);
    if (persist && designSpecSchema.safeParse(next).success)
      save.saveSpec(next);
  }

  function adjust(block: BlockId, value: BlockAdjust | null, persist = true) {
    if (!spec) return;
    changeSpec(
      { ...spec, adjust: withBlock(spec.adjust, scope, block, value) },
      persist,
    );
  }

  function changeCopy(next: CopyInput) {
    setCopy(next);
    if (savedCopy) save.saveCopy(savedCopy.id, next);
  }

  function changeFormat(next: string) {
    setFormatId(next);
    // A size edit belongs to one size: switching sizes goes back to editing all of them.
    if (scope !== "all") setScope("all");
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/p/$postId"
          params={{ postId }}
          className="text-fg-subtle hover:text-fg text-caption flex items-center gap-1"
        >
          <ArrowLeft className="size-3.5" />
          All designs
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-fg-subtle text-caption" role="status">
            {save.saving ? "Saving…" : "Saved"}
          </span>
          <select
            value={formatId}
            onChange={(event) => changeFormat(event.target.value)}
            aria-label="Size"
            className={cn(inputClasses, "h-9 w-56")}
          >
            {FORMATS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.width}×{item.height}
              </option>
            ))}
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
            Duplicate
          </Button>
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Delete for good"
            onConfirm={() => remove.mutate({ postId, designId })}
          >
            Delete
          </ConfirmButton>
        </div>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="flex w-full shrink-0 flex-col gap-2 lg:w-44">
          <h2 className="text-fg-subtle text-caption px-2.5">Blocks</h2>
          <BlockList
            blocks={blocks}
            selected={selected}
            hidden={(block) =>
              blockAdjust(spec.adjust, format.id, block).hidden
            }
            onSelect={setSelected}
            onToggle={(block) => {
              const value = blockAdjust(spec.adjust, formatScope, block);
              adjust(block, { ...value, hidden: !value.hidden });
            }}
          />
        </aside>
        <div className="min-w-0 flex-1">
          <EditorStage
            spec={spec}
            copy={copy}
            brand={data.post.brand}
            language={data.language}
            format={format}
            scope={scope}
            selected={selected}
            onSelect={setSelected}
            onAdjust={(block, value, done) => adjust(block, value, done)}
          />
        </div>
        <aside className="rounded-panel border-line bg-surface flex w-full shrink-0 flex-col gap-4 border p-4 lg:w-80">
          {selected ? (
            <BlockPanel
              block={selected}
              value={blockAdjust(spec.adjust, formatScope, selected)}
              scope={scope}
              format={format}
              ownEdit={Boolean(
                formatScope && spec.adjust?.[formatScope]?.[selected],
              )}
              copy={copy}
              onScope={setScope}
              onChange={(value) => adjust(selected, value)}
              onReset={() => adjust(selected, null)}
              onCopy={changeCopy}
            />
          ) : (
            <DesignPanel
              spec={spec}
              language={data.language}
              onChange={(next) => changeSpec(next)}
            />
          )}
          {selected ? (
            <Button
              size="sm"
              variant="ghost"
              className="self-start"
              onClick={() => setSelected(null)}
            >
              Design settings
            </Button>
          ) : (
            <p className="text-fg-subtle text-caption">
              Click a block on the canvas to move, resize, hide or edit it.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
