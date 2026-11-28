import { useMutation } from "@tanstack/react-query";
import { ChevronDown, Download } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { downloadText } from "~/ui/download-text";

const FORMATS = [
  { id: "1password", label: "1Password CSV" },
  { id: "bitwarden", label: "Bitwarden CSV" },
] as const;

// Copies the project into the person's own password manager. Logs one export per secret.
export function ExportMenu({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const exportCsv = useMutation(
    trpc.secrets.exportCsv.mutationOptions({
      onSuccess: ({ filename, csv, count }) => {
        downloadText(filename, csv, "text/csv");
        toast.success(`Exported ${count} secrets`, {
          description:
            "Import the file in your password manager, then delete it.",
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <details className="relative">
      <summary
        className={buttonVariants({
          variant: "secondary",
          className: "list-none [&::-webkit-details-marker]:hidden",
        })}
      >
        <Download />
        Export
        <ChevronDown />
      </summary>
      <div className="rounded-control border-line-strong bg-surface shadow-menu absolute right-0 z-30 mt-1 flex w-56 flex-col border p-1">
        {FORMATS.map((format) => (
          <button
            key={format.id}
            type="button"
            disabled={exportCsv.isPending}
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              exportCsv.mutate({ projectId, format: format.id });
            }}
            className="rounded-chip hover:bg-raised cursor-pointer px-3 py-2 text-left text-sm"
          >
            {format.label}
          </button>
        ))}
        <p className="text-fg-subtle text-2xs px-3 pt-1 pb-2">
          The file holds plain text. Delete it after import.
        </p>
      </div>
    </details>
  );
}
