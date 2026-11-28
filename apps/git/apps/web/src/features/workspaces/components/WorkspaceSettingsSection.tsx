import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useRefreshWorkspace } from "~/features/workspaces/use-refresh-workspace";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";
import { TextInput } from "~/ui/TextInput";

export function WorkspaceSettingsSection({
  slug,
  name,
  repoCount,
}: {
  slug: string;
  name: string;
  repoCount: number;
}) {
  const trpc = useTRPC();
  const router = useRouter();
  const refresh = useRefreshWorkspace();
  const save = useMutation(
    trpc.workspaces.rename.mutationOptions({ onSuccess: refresh }),
  );
  const del = useMutation(
    trpc.workspaces.remove.mutationOptions({
      onSuccess: () => router.navigate({ to: "/" }),
    }),
  );
  return (
    <div className="space-y-10">
      <section>
        <SectionHeader title="General" />
        <form
          className={`${panel} space-y-4 p-4 sm:p-5`}
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              slug,
              name: formText(new FormData(e.currentTarget), "name"),
            });
          }}
        >
          <Field
            label="Name"
            hint={`The path stays ${slug}, so clone URLs keep working.`}
          >
            <TextInput
              name="name"
              defaultValue={name}
              required
              {...noAutofill}
            />
          </Field>
          <FormError message={save.error?.message ?? ""} />
          <Button variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </form>
      </section>
      <section>
        <SectionHeader
          title="Delete workspace"
          description="Only an empty workspace can be deleted. Delete or move its repositories first."
        />
        <div className="rounded-panel border-danger/40 bg-danger/5 space-y-3 border p-4 sm:p-5">
          <FormError message={del.error?.message ?? ""} />
          <Button
            variant="danger"
            disabled={repoCount > 0 || del.isPending}
            onClick={() => del.mutate({ slug })}
          >
            Delete this workspace
          </Button>
        </div>
      </section>
    </div>
  );
}
