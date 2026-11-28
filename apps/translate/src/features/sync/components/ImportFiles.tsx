import type { ImportFile } from "~/features/sync/import-files";
import type { ProjectView } from "~/features/translations/translation-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { SettingsSection } from "~/features/projects/components/SettingsSection";
import { ImportFileRow } from "~/features/sync/components/ImportFileRow";
import { ImportPreview } from "~/features/sync/components/ImportPreview";
import { readImportFile } from "~/features/sync/import-files";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Input } from "~/ui/Input";

export function ImportFiles({ project }: { project: ProjectView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<ImportFile[]>([]);
  const [overwrite, setOverwrite] = useState(false);
  const preview = useMutation(
    trpc.sync.previewImport.mutationOptions({
      onError: (error) => toast.error(error.message),
    }),
  );
  const run = useMutation(
    trpc.sync.importFiles.mutationOptions({
      onSuccess: async (result) => {
        toast.success(
          result.changeNumber === null
            ? "Nothing changed."
            : `Change #${result.changeNumber}: ${result.keysCreated} new keys, ${result.valuesChanged} texts.`,
        );
        setFiles([]);
        preview.reset();
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const locales = project.locales.map((locale) => locale.code);
  const ready = files.length > 0 && files.every((file) => file.locale !== "");

  const update = (next: ImportFile[], nextOverwrite = overwrite) => {
    setFiles(next);
    setOverwrite(nextOverwrite);
    if (next.length === 0 || next.some((file) => file.locale === "")) {
      preview.reset();
      return;
    }
    preview.mutate({
      project: project.slug,
      files: next.map(({ locale, values }) => ({ locale, values })),
      overwrite: nextOverwrite,
    });
  };

  const addFiles = async (list: FileList | null) => {
    const read = await Promise.all(
      [...(list ?? [])].map((file) => readImportFile(file, locales)),
    );
    const added: ImportFile[] = [];
    for (const result of read) {
      if ("error" in result) toast.error(`${result.name} ${result.error}`);
      else added.push(result);
    }
    if (added.length > 0) update([...files, ...added]);
  };

  const canImport =
    ready &&
    preview.data !== undefined &&
    !preview.isPending &&
    preview.data.edits > 0 &&
    preview.data.edits <= preview.data.maxEdits;

  return (
    <SettingsSection
      title="Import JSON files"
      description="Load existing language files once, e.g. et.json and en.json. New keys are added and empty texts filled. Texts Copydeck already has stay, unless you replace them."
    >
      {files.length > 0 ? (
        <ul className="divide-line rounded-control border-line flex flex-col divide-y border">
          {files.map((file, index) => (
            <ImportFileRow
              key={`${file.name}:${index}`}
              file={file}
              locales={project.locales}
              onLocaleChange={(locale) =>
                update(
                  files.map((item, i) =>
                    i === index ? { ...item, locale } : item,
                  ),
                )
              }
              onRemove={() => update(files.filter((_, i) => i !== index))}
            />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <label className="rounded-control border-line-strong bg-raised/70 hover:border-accent/50 inline-flex h-10 cursor-pointer items-center gap-2 border px-4 text-sm font-medium [&_svg]:size-4">
          <Upload />
          Choose files
          <input
            type="file"
            accept=".json,application/json"
            multiple
            className="sr-only"
            onChange={(event) => {
              const input = event.currentTarget;
              void addFiles(input.files).finally(() => {
                input.value = "";
              });
            }}
          />
        </label>
        {files.length > 0 ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(event) => update(files, event.currentTarget.checked)}
              className="size-4 accent-(--accent)"
            />
            Replace texts that differ
          </label>
        ) : null}
      </div>
      {preview.data && ready ? (
        <ImportPreview preview={preview.data} overwrite={overwrite} />
      ) : null}
      {canImport ? (
        <form
          className="flex flex-wrap gap-2"
          action={(form) =>
            run.mutate({
              project: project.slug,
              files: files.map(({ locale, values }) => ({ locale, values })),
              overwrite,
              message: String(form.get("message") ?? ""),
            })
          }
        >
          <Input
            name="message"
            aria-label="Why"
            defaultValue={`Imported ${files.map((file) => file.name).join(", ")}`}
            className="flex-1"
            required
          />
          <Button type="submit" variant="primary" loading={run.isPending}>
            Import
          </Button>
        </form>
      ) : null}
    </SettingsSection>
  );
}
