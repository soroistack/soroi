import type { EditorView } from "@tiptap/pm/view";
import type { DocNode } from "~/features/pages/doc";
import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { toast } from "sonner";
import { isImage, uploadImage } from "~/features/files/upload-image";
import { PageLink } from "~/features/pages/components/page-link-node";
import { SlashCommand } from "~/features/pages/components/slash-command";
import { linkCandidates } from "~/features/pages/link-candidates";
import { putInList } from "~/features/pages/page-cache";
import { trpcClient, useTRPC } from "~/platform/trpc-client";

function insertImages(
  view: EditorView,
  pageId: string,
  files: File[],
  at?: number,
) {
  for (const file of files) {
    uploadImage(file, pageId).then(
      (src) => {
        const node = view.state.schema.nodes.image!.create({ src });
        const tr =
          at === undefined
            ? view.state.tr.replaceSelectionWith(node)
            : view.state.tr.insert(
                Math.min(at, view.state.doc.content.size),
                node,
              );
        view.dispatch(tr);
      },
      (error: Error) => toast.error(error.message),
    );
  }
}

function imagesIn(data: DataTransfer | null) {
  return Array.from(data?.files ?? []).filter(isImage);
}

export function usePageEditor(
  page: { id: string; doc: DocNode },
  guest: boolean,
  onChange: (doc: DocNode) => void,
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // The editor keeps its first options, so callbacks read the latest values through refs.
  const latest = useRef({ onChange });
  latest.current = { onChange };

  return useEditor(
    {
      // The server renders DocView instead. The editor mounts in the browser.
      immediatelyRender: false,
      content: page.doc,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          link: { openOnClick: false, autolink: true },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Image,
        SlashCommand,
        Placeholder.configure({
          placeholder: guest
            ? "Write here. Type / for headings and lists."
            : "Write here. Type / for headings and lists, [[ to link a page.",
        }),
        PageLink.configure({
          linking: !guest,
          candidates: (query) =>
            linkCandidates(
              queryClient.getQueryData(trpc.pages.list.queryKey())?.pages ?? [],
              query,
              page.id,
            ),
          createPage: async (title) => {
            const created = await trpcClient.pages.create.mutate({ title });
            putInList(queryClient, trpc, created);
            return created;
          },
        }),
      ],
      editorProps: {
        attributes: { class: "doc min-h-72 outline-none" },
        handlePaste: (view, event) => {
          const files = imagesIn(event.clipboardData);
          if (files.length === 0) return false;
          insertImages(view, page.id, files);
          return true;
        },
        handleDrop: (view, event, _slice, moved) => {
          const files = moved ? [] : imagesIn(event.dataTransfer);
          if (files.length === 0) return false;
          event.preventDefault();
          const at = view.posAtCoords({
            left: event.clientX,
            top: event.clientY,
          })?.pos;
          insertImages(view, page.id, files, at);
          return true;
        },
      },
      onUpdate: ({ editor }) =>
        latest.current.onChange(editor.getJSON() as DocNode),
    },
    [page.id],
  );
}
