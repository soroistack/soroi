import type { MergeChoice } from "~/features/branches/branches";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { GitMerge } from "lucide-react";
import { toast } from "sonner";
import { MAIN_BRANCH } from "~/features/branches/branches";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface MergeBranchDialogProps {
  slug: string;
  source: string;
  target: string;
  choices: Record<string, MergeChoice>;
  // Conflicts with no side picked yet. The merge waits for them.
  unresolved: number;
  texts: number;
  newKeys: number;
}

function count(total: number, word: string) {
  return `${total} ${word}${total === 1 ? "" : "s"}`;
}

export function MergeBranchDialog({
  slug,
  source,
  target,
  choices,
  unresolved,
  texts,
  newKeys,
}: MergeBranchDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const merge = useMutation(
    trpc.branches.merge.mutationOptions({
      onSuccess: async (result) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.branches.pathKey() }),
          queryClient.invalidateQueries({
            queryKey: trpc.translations.pathKey(),
          }),
          queryClient.invalidateQueries({ queryKey: trpc.projects.pathKey() }),
        ]);
        setOpen(false);
        toast.success(
          result.changeNumber
            ? `Merged ${source} into ${target} as change #${result.changeNumber}`
            : `Merged. ${target} already had these texts.`,
        );
        if (result.changeNumber)
          void navigate({
            to: "/p/$project/changes/$number",
            params: { project: slug, number: String(result.changeNumber) },
          });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant="branch"
          size="sm"
          disabled={unresolved > 0}
          title={
            unresolved > 0
              ? `Pick a side for ${count(unresolved, "conflict")} first.`
              : undefined
          }
        >
          <GitMerge />
          Merge
        </Button>
      }
      title={`Merge ${source} into ${target}?`}
      description={`${count(newKeys, "new key")} and ${count(texts, "text")} go to ${target} as one change. ${
        target === MAIN_BRANCH
          ? `The app gets them on its next translate pull. ${source} closes and stays in the history.`
          : `translate pull --branch ${target} gets them. ${source === MAIN_BRANCH ? "" : `${source} stays open.`}`
      }`}
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        action={(form) =>
          merge.mutate({
            project: slug,
            source,
            target,
            choices,
            message: String(form.get("message") ?? "") || undefined,
          })
        }
      >
        <Field
          label="Why (optional)"
          htmlFor="merge-message"
          hint={`Without it the change says "Merged ${source} into ${target}".`}
        >
          <Input
            id="merge-message"
            name="message"
            placeholder="Checkout redesign released, task ABC-42"
          />
        </Field>
        <Button type="submit" variant="branch" loading={merge.isPending}>
          Merge
        </Button>
      </form>
    </Dialog>
  );
}
