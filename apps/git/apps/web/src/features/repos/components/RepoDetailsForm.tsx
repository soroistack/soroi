import type { RepoHeader } from "~/features/browse/browse";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";
import { Select } from "~/ui/Select";
import { TextInput } from "~/ui/TextInput";

export function RepoDetailsForm({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const save = useMutation(
    trpc.repos.update.mutationOptions({
      onSuccess: async ({ url }) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.browse.repo.queryKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.repos.mine.queryKey(),
        });
        if (url !== `/${repo.fullName}`)
          await router.navigate({ href: `${url}/settings`, replace: true });
      },
    }),
  );

  return (
    <section>
      <SectionHeader title="General" />
      <form
        key={repo.fullName}
        className={`${panel} space-y-4 p-4 sm:p-5`}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          save.mutate({
            ns: repo.namespace,
            name: repo.name,
            newName: formText(form, "name"),
            description: formText(form, "description"),
            isPrivate: form.get("visibility") === "private",
            defaultBranch: repo.empty
              ? undefined
              : formText(form, "defaultBranch"),
          });
        }}
      >
        <Field
          label="Name"
          hint="Renaming changes the clone URL. Update your remotes after."
        >
          <TextInput
            name="name"
            defaultValue={repo.name}
            required
            {...noAutofill}
          />
        </Field>
        <Field label="Description">
          <TextInput
            name="description"
            defaultValue={repo.description}
            {...noAutofill}
          />
        </Field>
        {!repo.empty && (
          <Field
            label="Default branch"
            hint="New merge requests target it, and the repository page shows it."
          >
            <Select
              name="defaultBranch"
              defaultValue={repo.defaultBranch}
              className="self-start font-mono text-xs sm:max-w-xs"
            >
              {repo.branches.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Visibility">
          <Select
            name="visibility"
            defaultValue={repo.isPrivate ? "private" : "public"}
            className="self-start"
          >
            <option value="private">Private</option>
            <option value="public">Public</option>
          </Select>
        </Field>
        <FormError message={save.error?.message ?? ""} />
        <Button variant="primary" disabled={save.isPending}>
          Save
        </Button>
      </form>
    </section>
  );
}
