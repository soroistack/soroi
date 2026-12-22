import type { ProjectView } from "~/features/translations/translation-types";
import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SettingsSection } from "~/features/projects/components/SettingsSection";
import { localeName } from "~/features/projects/projects";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Input } from "~/ui/Input";

export function LocaleSettings({ project }: { project: ProjectView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() });
  const add = useMutation(
    trpc.projects.addLocale.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.projects.removeLocale.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const [removing, setRemoving] = useState<{
    code: string;
    name: string;
  } | null>(null);

  return (
    <SettingsSection
      title="Languages"
      description="Each language is one JSON file in the repo. Removing a language deletes its texts here; the history keeps them."
    >
      <ul className="divide-line flex flex-col divide-y">
        {project.locales.map((locale) => (
          <li key={locale.code} className="flex items-center gap-3 py-2">
            <span className="w-12 font-mono text-sm uppercase">
              {locale.code}
            </span>
            <span className="text-fg-muted flex-1 text-sm">
              {locale.name}
              {locale.code === project.sourceLocale ? (
                <span className="text-fg-subtle"> · source</span>
              ) : null}
            </span>
            <span className="text-caption text-fg-subtle font-mono">
              {project.stats.filled[locale.code] ?? 0}/{project.stats.keys}
            </span>
            {locale.code === project.sourceLocale ? null : (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                onClick={() => setRemoving(locale)}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name} and its ${project.stats.filled[removing.code] ?? 0} texts?`}
          confirmLabel="Remove language"
          onConfirm={() =>
            remove.mutate({ project: project.slug, code: removing.code })
          }
          onClose={() => setRemoving(null)}
        >
          The history keeps them.
        </ConfirmDialog>
      )}
      <form
        className="flex gap-2"
        action={(form) => {
          const code = String(form.get("code") ?? "").trim();
          add.mutate({
            project: project.slug,
            locale: { code, name: localeName(code) },
          });
        }}
      >
        <Input
          name="code"
          mono
          placeholder="fi"
          aria-label="Language code"
          className="w-28"
          required
        />
        <Button type="submit" loading={add.isPending}>
          Add language
        </Button>
      </form>
    </SettingsSection>
  );
}
