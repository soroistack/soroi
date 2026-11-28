import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// `group` null publishes every draft in the project.
export function PublishDraftsDialog({
  slug,
  group,
  count,
}: {
  slug: string;
  group: string | null;
  count: number;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const publish = useMutation(
    trpc.translations.publishDrafts.mutationOptions({
      onSuccess: async (result) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.translations.pathKey(),
          }),
          queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() }),
        ]);
        setOpen(false);
        toast.success(
          `Published ${result.published} drafts as change #${result.changeSet?.number}`,
        );
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const drafts = count === 1 ? "1 draft" : `${count} drafts`;

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant={group === null ? "secondary" : "draft"} size="sm">
          {group === null ? `Publish all ${drafts}` : `Publish ${drafts}`}
        </Button>
      }
      title={group === null ? `Publish all ${drafts}?` : `Publish "${group}"?`}
      description={`The ${drafts} become the live texts. The app gets them on its next translate pull. The old texts stay in the history.`}
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        action={(form) =>
          publish.mutate({
            project: slug,
            group,
            message: String(form.get("message") ?? "") || undefined,
          })
        }
      >
        <Field
          label="Note"
          htmlFor="publish-message"
          hint="Optional. For example the release version."
        >
          <Input
            id="publish-message"
            name="message"
            placeholder="Release 2.4"
          />
        </Field>
        <Button type="submit" variant="draft" loading={publish.isPending}>
          Publish
        </Button>
      </form>
    </Dialog>
  );
}
