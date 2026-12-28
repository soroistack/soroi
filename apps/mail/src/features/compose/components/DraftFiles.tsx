import type { DraftView } from "~/features/compose/server/service";
import { useRef } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { fileSize } from "~/features/attachments/file-size";
import { uploadDraftFile } from "~/features/compose/upload-draft-file";
import { useBox } from "~/features/mailbox/components/use-box";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useTRPC } from "~/platform/trpc-client";

export function DraftFiles({ draft }: { draft: DraftView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const box = useBox();
  const picker = useRef<HTMLInputElement>(null);
  const refresh = () => queryClient.invalidateQueries(trpc.drafts.pathFilter());
  const add = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) await uploadDraftFile(box, draft.id, file);
    },
    onError: (error) => toast.error(error.message),
    onSettled: refresh,
  });
  const remove = useMutation(
    trpc.drafts.removeFile.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSettled: refresh,
    }),
  );
  useKeys({ attach: () => picker.current?.click() });
  return (
    <>
      {draft.files.map((file) => (
        <span
          key={file.id}
          className="bg-raised/70 rounded-control order-first flex max-w-full items-center gap-2 py-1 pr-1 pl-3 text-sm"
        >
          <span className="min-w-0 truncate">{file.name}</span>
          <span className="text-fg-subtle text-2xs shrink-0 font-mono">
            {fileSize(file.size)}
          </span>
          <button
            type="button"
            aria-label={`Remove ${file.name}`}
            onClick={() =>
              remove.mutate({ box, id: draft.id, fileId: file.id })
            }
            className="text-fg-muted hover:text-fg hover:bg-surface rounded-chip grid size-6 cursor-pointer place-items-center transition-colors"
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) add.mutate(files);
        }}
      />
      <Button
        size="sm"
        variant="ghost"
        loading={add.isPending}
        onClick={() => picker.current?.click()}
      >
        <Paperclip />
        Attach
        <KeyHint id="attach" />
      </Button>
    </>
  );
}
