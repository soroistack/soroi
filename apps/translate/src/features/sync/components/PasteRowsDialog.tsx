import type { PastedRows } from "~/features/sync/paste-rows";
import type { ProjectView } from "~/features/translations/translation-types";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ClipboardPaste } from "lucide-react";
import { toast } from "sonner";
import { ImportPreview } from "~/features/sync/components/ImportPreview";
import { pasteToFiles, readPaste } from "~/features/sync/paste-rows";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { inputClasses } from "~/ui/input-classes";
import { Textarea } from "~/ui/Textarea";

const SHOWN_ROWS = 4;

export function PasteRowsDialog({
  project,
  branch,
}: {
  project: ProjectView;
  // Null for main.
  branch: string | null;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [paste, setPaste] = useState<PastedRows | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const preview = useMutation(
    trpc.sync.previewImport.mutationOptions({
      onError: (error) => toast.error(error.message),
    }),
  );
  const save = useMutation(
    trpc.sync.importFiles.mutationOptions({
      onSuccess: async (result) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.translations.pathKey(),
          }),
          queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.branches.pathKey() }),
        ]);
        toast.success(
          result.changeNumber === null
            ? "Nothing changed"
            : `Saved as change #${result.changeNumber}: ${result.keysCreated} new keys, ${result.valuesChanged} texts`,
        );
        setOpen(false);
        setText("");
        setPaste(null);
        preview.reset();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  const converted = paste ? pasteToFiles(paste.rows, paste.columns) : null;
  const chosen = paste?.columns.filter(Boolean) ?? [];
  const twice = chosen.find((code, index) => chosen.indexOf(code) !== index);

  // Waits for a pause in typing, so a paste asks the server once.
  function check(next: PastedRows | null) {
    window.clearTimeout(timer.current);
    const files = next ? pasteToFiles(next.rows, next.columns).files : [];
    if (files.length === 0) {
      preview.reset();
      return;
    }
    timer.current = window.setTimeout(() => {
      preview.mutate({
        project: project.slug,
        branch: branch ?? undefined,
        files,
        overwrite: true,
      });
    }, 300);
  }

  function changeText(value: string) {
    setText(value);
    const next = value.trim() ? readPaste(value, project.locales) : null;
    setPaste(next);
    check(next);
  }

  function changeColumn(index: number, locale: string) {
    if (!paste) return;
    const next = {
      ...paste,
      columns: paste.columns.map((code, i) => (i === index ? locale : code)),
    };
    setPaste(next);
    check(next);
  }

  const canSave =
    converted !== null &&
    converted.files.length > 0 &&
    !twice &&
    preview.data !== undefined &&
    !preview.isPending &&
    preview.data.edits > 0 &&
    preview.data.edits <= preview.data.maxEdits;

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button size="sm">
          <ClipboardPaste />
          Paste rows
        </Button>
      }
      title={branch ? `Paste rows on ${branch}` : "Paste rows"}
      description="One row per key: the key, then one column per language. Copy the rows from a spreadsheet, or paste CSV. New keys are added and texts are replaced. Empty cells keep the text."
      size="xl"
    >
      <form
        className="flex flex-col gap-4"
        action={(form) => {
          if (!converted) return;
          save.mutate({
            project: project.slug,
            branch: branch ?? undefined,
            files: converted.files,
            overwrite: true,
            message: String(form.get("message") ?? ""),
          });
        }}
      >
        <Textarea
          aria-label="Rows"
          value={text}
          onChange={(event) => changeText(event.currentTarget.value)}
          placeholder={`checkout.pay\t${project.locales.map((locale) => `${locale.name} text`).join("\t")}`}
          spellCheck={false}
          wrap="off"
          className="text-caption max-h-60 min-h-32 font-mono"
        />
        {paste && paste.rows.length > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="rounded-control bg-raised/40 overflow-x-auto">
              <table className="text-caption w-full">
                <thead>
                  <tr>
                    {paste.columns.map((code, index) => (
                      <th
                        key={index}
                        className="p-2 text-left font-medium whitespace-nowrap"
                      >
                        {index === 0 ? (
                          "Key"
                        ) : (
                          <div className="relative">
                            <select
                              aria-label={`Language of column ${index + 1}`}
                              aria-invalid={code === twice || undefined}
                              value={code}
                              onChange={(event) =>
                                changeColumn(index, event.currentTarget.value)
                              }
                              className={cn(
                                inputClasses,
                                "h-8 min-w-32 cursor-pointer appearance-none pr-8",
                              )}
                            >
                              <option value="">Skip</option>
                              {project.locales.map((locale) => (
                                <option key={locale.code} value={locale.code}>
                                  {locale.name} ({locale.code})
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="text-fg-subtle pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" />
                          </div>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paste.rows.slice(0, SHOWN_ROWS).map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {paste.columns.map((code, index) => (
                        <td
                          key={index}
                          className={cn(
                            "max-w-56 truncate px-2 py-1.5",
                            index === 0 ? "font-mono" : "text-fg-muted",
                            index > 0 && !code && "text-fg-subtle line-through",
                          )}
                        >
                          {row[index] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-caption text-fg-subtle">
              {paste.rows.length} {paste.rows.length === 1 ? "row" : "rows"}
              {paste.header ? ", first line read as column names" : ""}
              {paste.rows.length > SHOWN_ROWS
                ? `. The first ${SHOWN_ROWS} are shown.`
                : "."}
            </p>
            {twice ? (
              <p className="text-caption text-danger">
                Two columns are{" "}
                {project.locales.find((locale) => locale.code === twice)
                  ?.name ?? twice}
                . Pick another language for one of them, or skip it.
              </p>
            ) : null}
            {converted && converted.badKeys.length > 0 ? (
              <p className="text-caption text-danger">
                {converted.badKeys.length === 1
                  ? "1 row is skipped, its key"
                  : `${converted.badKeys.length} rows are skipped, their keys`}{" "}
                may use only letters, digits, - and _ between dots:{" "}
                <span className="font-mono">
                  {converted.badKeys.slice(0, 5).join(", ")}
                </span>
                {converted.badKeys.length > 5 ? " and more" : ""}.
              </p>
            ) : null}
          </div>
        ) : null}
        {preview.data && converted && converted.files.length > 0 ? (
          <ImportPreview preview={preview.data} overwrite source="rows" />
        ) : null}
        <Field label="Why (optional)" htmlFor="paste-message">
          <Input
            id="paste-message"
            name="message"
            placeholder="Updated order texts, task ABC-42"
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!canSave}
            loading={save.isPending}
          >
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
