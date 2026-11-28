import type { DesignDocument } from "~/features/design/design";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Canvas } from "~/features/editor/components/Canvas";
import { LeftPanel } from "~/features/editor/components/LeftPanel";
import { RightPanel } from "~/features/editor/components/RightPanel";
import { ToolDock } from "~/features/editor/components/ToolDock";
import { createEditorStore } from "~/features/editor/editor-store";
import { EditorContext } from "~/features/editor/use-editor";
import { trpcClient } from "~/platform/trpc-client";

export function EditorPage({
  slug,
  name,
  doc,
  nodeId,
}: {
  slug: string;
  name: string;
  doc: DesignDocument;
  nodeId?: string;
}) {
  const [store] = useState(() =>
    createEditorStore({
      doc,
      selection: nodeId ? [nodeId] : [],
      save: (ops) => trpcClient.design.save.mutate({ project: slug, ops }),
      load: () => trpcClient.design.document.query({ project: slug }),
      upload: async (file) => {
        const response = await fetch(
          `/api/assets?project=${encodeURIComponent(slug)}`,
          {
            method: "POST",
            headers: { "Content-Type": file.type },
            body: file,
          },
        );
        const body = (await response.json()) as {
          url?: string;
          error?: string;
        };
        if (!response.ok || !body.url)
          throw new Error(body.error ?? "The upload failed.");
        return body.url;
      },
      onError: (message) => toast.error(message),
    }),
  );

  // Live updates: MCP writes and other people's saves arrive as new versions.
  useEffect(() => {
    const source = new EventSource(`/api/live/${encodeURIComponent(slug)}`);
    source.addEventListener("version", (event) =>
      store.remoteVersion(Number((event as MessageEvent).data)),
    );
    return () => source.close();
  }, [slug, store]);

  return (
    <EditorContext.Provider value={store}>
      <div className="bg-board relative h-dvh overflow-hidden">
        <Canvas />
        <LeftPanel slug={slug} name={name} />
        <RightPanel />
        <ToolDock />
      </div>
    </EditorContext.Provider>
  );
}
