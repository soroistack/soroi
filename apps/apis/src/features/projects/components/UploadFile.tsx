import { useRef } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const MAX_BYTES = 5_000_000;

export function UploadFile() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const create = useMutation(
    trpc.projects.createFromFile.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries(trpc.projects.list.pathFilter());
        await navigate({ to: "/p/$projectId", params: { projectId: id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col items-start gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Or start from a file</h2>
        <p className="text-fg-muted max-w-prose">
          An OpenAPI 3 file in JSON, or a description from Soroi Roundtrip.
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="API file"
        className="sr-only"
        tabIndex={-1}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (file.size > MAX_BYTES) {
            toast.error("The file is over 5 MB.");
            return;
          }
          create.mutate({ text: await file.text() });
        }}
      />
      <Button loading={create.isPending} onClick={() => input.current?.click()}>
        <Upload />
        Pick a file
      </Button>
    </section>
  );
}
