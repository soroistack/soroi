import { useRef } from "react";
import { Button, ConfirmButton, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { FileSpreadsheet, FileUp, Globe, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  OPEN_ACCEPT,
  readSpreadsheet,
} from "~/features/files/spreadsheet-file";
import { useTRPC } from "~/platform/trpc-client";

export function WorkbookList() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const { data: sheets } = useSuspenseQuery(trpc.workbooks.list.queryOptions());

  const create = useMutation(
    trpc.workbooks.create.mutationOptions({
      onSuccess: ({ id }) => {
        void queryClient.invalidateQueries({
          queryKey: trpc.workbooks.list.queryKey(),
        });
        void navigate({ to: "/s/$workbookId", params: { workbookId: id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.workbooks.delete.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.workbooks.list.queryKey(),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );

  async function openFile(file: File) {
    try {
      const book = await readSpreadsheet(
        file.name,
        new Uint8Array(await file.arrayBuffer()),
      );
      create.mutate({ id: crypto.randomUUID(), ...book });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 overflow-y-auto px-4 py-10 sm:px-6">
      <PageHeader
        title="Sheets"
        description="Every member of the workspace sees and changes these sheets."
        actions={
          <>
            <input
              ref={fileInput}
              type="file"
              accept={OPEN_ACCEPT}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void openFile(file);
              }}
            />
            <Button
              onClick={() => fileInput.current?.click()}
              disabled={create.isPending}
            >
              <FileUp />
              Open file
            </Button>
            <Button
              variant="primary"
              onClick={() => create.mutate({ id: crypto.randomUUID() })}
              loading={create.isPending}
            >
              <Plus />
              New sheet
            </Button>
          </>
        }
      />
      {sheets.length === 0 ? (
        <div className="border-line rounded-panel flex flex-col items-center gap-3 border border-dashed px-6 py-16 text-center">
          <FileSpreadsheet className="text-fg-subtle size-8" />
          <p className="text-fg-muted max-w-sm">
            No sheets yet. Make a new one, or open an .xlsx, .ods or .csv file
            from Excel, Google Sheets, LibreOffice or your bank.
          </p>
        </div>
      ) : (
        <ul className="border-line rounded-panel divide-line divide-y border">
          {sheets.map((sheet) => (
            <li key={sheet.id} className="group flex items-center gap-3 pr-2">
              <Link
                to="/s/$workbookId"
                params={{ workbookId: sheet.id }}
                className="hover:bg-raised/60 flex min-w-0 flex-1 items-center gap-3 px-4 py-3 transition-colors"
              >
                <FileSpreadsheet className="text-accent size-4 shrink-0" />
                <span className="truncate font-medium">{sheet.title}</span>
                {sheet.shared ? (
                  <Globe
                    aria-label="Shared with a public link"
                    className="text-fg-subtle size-3.5 shrink-0"
                  />
                ) : null}
                <span className="text-fg-subtle text-caption ml-auto shrink-0 tabular-nums">
                  {sheet.updatedAt.toISOString().slice(0, 10)}
                </span>
              </Link>
              <ConfirmButton
                variant="ghost"
                size="sm"
                aria-label={`Delete ${sheet.title}`}
                confirmLabel="Delete?"
                onConfirm={() => remove.mutate({ workbookId: sheet.id })}
              >
                <Trash2 />
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
