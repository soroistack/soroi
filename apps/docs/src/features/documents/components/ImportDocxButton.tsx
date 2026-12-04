import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { putInList } from "~/features/documents/document-cache";
import { trpcClient, useTRPC } from "~/platform/trpc-client";

const DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function ImportDocxButton() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function importFile(file: File) {
    setBusy(true);
    try {
      // The Word reader is big, so it loads only when someone imports a file.
      const { importDocx } = await import("~/features/documents/docx-import");
      const imported = await importDocx(file);
      const created = await trpcClient.documents.create.mutate(imported);
      putInList(queryClient, trpc, created);
      void navigate({
        to: "/d/$documentId",
        params: { documentId: created.id },
      });
    } catch (error) {
      toast.error(
        error instanceof Error && error.message.includes("too long")
          ? error.message
          : "This file could not be read as a Word document.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? null : <FileUp />}
        Import .docx
      </Button>
      <input
        ref={input}
        type="file"
        accept={`.docx,${DOCX}`}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />
    </>
  );
}
