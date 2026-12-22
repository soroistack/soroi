import type { Editor } from "@tiptap/react";
import { useState } from "react";
import { appRuns, isLocal } from "@soroi/suite/urls";
import { AttachDialog, Button, copyFromFiles } from "@soroi/ui";
import { FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function FromFilesButton({
  editor,
  pageId,
}: {
  editor: Editor | null;
  pageId: string;
}) {
  const [open, setOpen] = useState(false);
  if (!appRuns("files", isLocal(SOROI_DOMAIN))) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={!editor}
        title="Attach an image from Soroi Files"
        onClick={() => setOpen(true)}
      >
        <FolderOpen />
        From Files
      </Button>
      {open ? (
        <AttachDialog
          limits={{
            types: IMAGE_TYPES,
            wrongType: "Not an image",
            maxBytes: MAX_FILE_BYTES,
          }}
          onClose={() => setOpen(false)}
          onAttach={async (files) => {
            const images: { type: "image"; attrs: { src: string } }[] = [];
            for (const file of files) {
              try {
                const { url } = await copyFromFiles<{ url: string }>({
                  fileId: file.id,
                  pageId,
                });
                images.push({ type: "image", attrs: { src: url } });
              } catch (error) {
                toast.error(`${file.name}: ${(error as Error).message}`);
              }
            }
            // The person can leave the page before the copies are done.
            if (!editor || editor.isDestroyed || images.length === 0) return;
            // After the selection, because the last added image is selected and would be replaced.
            editor
              .chain()
              .focus()
              .insertContentAt(editor.state.selection.to, images)
              .run();
          }}
        />
      ) : null}
    </>
  );
}
