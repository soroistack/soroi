import type { PackResult } from "~/features/emojis/components/import-pack";
import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { FileArchive } from "lucide-react";
import { toast } from "sonner";
import { importPack } from "~/features/emojis/components/import-pack";
import { useTRPC } from "~/platform/trpc-client";

export function ImportPackButton({
  onDone,
}: {
  onDone: (result: PackResult) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function run(zip: File | undefined) {
    if (!zip) return;
    setProgress("Opening");
    try {
      const result = await importPack(zip, (done, total) =>
        setProgress(`${done} of ${total}`),
      );
      onDone(result);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The import failed.",
      );
    } finally {
      setProgress(null);
      await queryClient.invalidateQueries(trpc.emojis.list.pathFilter());
    }
  }

  return (
    <>
      <Button
        type="button"
        disabled={progress !== null}
        onClick={() => picker.current?.click()}
      >
        <FileArchive />
        {progress ? `Importing ${progress}` : "Import a zip"}
      </Button>
      <input
        ref={picker}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(event) => {
          void run(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </>
  );
}
