import type { ViewportId } from "~/features/prototypes/prototypes";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useLiveVersion } from "~/features/live/use-live-version";
import { canEdit, viewportWidth } from "~/features/prototypes/prototypes";
import { AgentBox } from "~/features/tweak/components/AgentBox";
import { ConflictBanner } from "~/features/tweak/components/ConflictBanner";
import { EditorTopBar } from "~/features/tweak/components/EditorTopBar";
import { OptionCanvas } from "~/features/tweak/components/OptionCanvas";
import { TweakPanel } from "~/features/tweak/components/TweakPanel";
import { describe, serializeDocument } from "~/features/tweak/tweak-dom";
import { useOptionSave } from "~/features/tweak/use-option-save";
import { useTweak } from "~/features/tweak/use-tweak";
import { useTRPC } from "~/platform/trpc-client";

export function OptionEditor({
  prototypeId,
  optionId,
  viewport,
  mode: wantedMode,
}: {
  prototypeId: string;
  optionId: string;
  viewport: ViewportId;
  mode: "tweak" | "preview";
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: prototype } = useSuspenseQuery(
    trpc.prototypes.get.queryOptions({ prototypeId }),
  );
  const { data: option } = useSuspenseQuery(
    trpc.prototypes.option.queryOptions({ optionId }),
  );
  const editable = canEdit(option.access);
  const mode = editable ? wantedMode : "preview";

  // The HTML in the tweak frame. It changes only on a reload, never on our own saves.
  const [frameHtml, setFrameHtml] = useState(option.html);
  const [previewHtml, setPreviewHtml] = useState<string | null>(
    mode === "preview" ? option.html : null,
  );

  const save = useOptionSave(optionId, option.version, () => currentHtml());
  const tweak = useTweak(save.changed);
  const currentHtml = () =>
    tweak.doc ? serializeDocument(tweak.doc) : frameHtml;

  // A newer version from an agent or another person loads right away, unless there are local
  // tweaks: then the banner asks which one to keep.
  const external = option.version > save.baseVersion;
  if (external && save.status === "saved" && option.html !== frameHtml) {
    setFrameHtml(option.html);
    if (mode === "preview") setPreviewHtml(option.html);
    save.reset(option.version);
  } else if (external && save.status === "saved") {
    save.reset(option.version);
  }

  useLiveVersion(prototypeId, null, () => {
    void queryClient.invalidateQueries({
      queryKey: trpc.prototypes.get.queryKey({ prototypeId }),
    });
    void queryClient.invalidateQueries({
      queryKey: trpc.prototypes.option.queryKey({ optionId }),
    });
  });

  function setSearch(next: { w?: ViewportId; mode?: "tweak" | "preview" }) {
    if (next.mode === "preview") setPreviewHtml(currentHtml());
    void navigate({
      to: ".",
      search: (old) => ({ ...old, ...next }),
      replace: true,
    });
  }

  function loadTheirs() {
    setFrameHtml(option.html);
    setPreviewHtml(option.html);
    save.reset(option.version);
  }

  return (
    <div className="bg-canvas flex h-dvh flex-col">
      <EditorTopBar
        prototype={prototype}
        option={option}
        viewport={viewport}
        mode={mode}
        editable={editable}
        status={save.status}
        canUndo={tweak.history.canUndo}
        canRedo={tweak.history.canRedo}
        onUndo={tweak.undo}
        onRedo={tweak.redo}
        onSearch={setSearch}
        currentHtml={currentHtml}
        beforeLeave={save.flush}
      />
      {save.status === "conflict" ? (
        <ConflictBanner
          by={option.updatedVia}
          onLoadTheirs={loadTheirs}
          onKeepMine={() => save.overwrite(option.version)}
        />
      ) : null}
      <div className="flex min-h-0 flex-1">
        <OptionCanvas
          html={frameHtml}
          previewHtml={previewHtml}
          mode={mode}
          width={viewportWidth(viewport)}
          tweak={tweak}
        />
        <aside className="bg-surface flex w-80 shrink-0 flex-col overflow-y-auto">
          {mode === "tweak" ? (
            <TweakPanel tweak={tweak} />
          ) : (
            <p className="text-fg-muted text-caption p-4">
              {editable
                ? "Preview runs the page's scripts. Switch to Tweak to move things and fix spacing."
                : "You can look at this prototype and copy it. Ask its owner for an edit link to change it."}
            </p>
          )}
          <div className="mt-auto">
            <AgentBox
              prototype={prototype}
              option={option}
              editable={editable}
              element={
                tweak.selected?.isConnected ? describe(tweak.selected) : null
              }
              currentHtml={currentHtml}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
