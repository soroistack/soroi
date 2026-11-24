import type { RepoHeader } from "~/features/browse/browse";
import { useId } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";
import { Select } from "~/ui/Select";
import { TextInput } from "~/ui/TextInput";

export function CollaboratorsSection({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const heading = useId();
  const target = { ns: repo.namespace, name: repo.name };
  const { data } = useSuspenseQuery(trpc.repos.settings.queryOptions(target));
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.repos.settings.queryKey(target),
    });
  const set = useMutation(
    trpc.repos.setCollaborator.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.repos.removeCollaborator.mutationOptions({ onSuccess: refresh }),
  );

  return (
    <section aria-labelledby={heading}>
      <SectionHeader
        id={heading}
        title="Collaborators"
        description={
          repo.linked
            ? "PlainGit users. Read can clone. Write can push and merge. Admin can change these settings."
            : "Read can clone. Write can push. Admin can change these settings."
        }
      />
      {data.collaborators.length > 0 && (
        <ul className={`${panel} divide-line mb-4 divide-y`}>
          {data.collaborators.map((c) => (
            <li
              key={c.userId}
              className="flex items-center gap-3 px-4 py-2.5 sm:px-5"
            >
              <Avatar name={c.username ?? ""} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {c.username}
              </span>
              <Select
                className="text-caption h-8"
                value={c.role}
                onChange={(e) =>
                  set.mutate({
                    ...target,
                    username: c.username ?? "",
                    role: e.target.value,
                  })
                }
                aria-label="Role"
              >
                <option value="read">Read</option>
                <option value="write">Write</option>
                <option value="admin">Admin</option>
              </Select>
              <Button
                size="sm"
                variant="danger"
                onClick={() => remove.mutate({ ...target, userId: c.userId })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          set.mutate(
            {
              ...target,
              username: formText(f, "username"),
              role: formText(f, "role"),
            },
            { onSuccess: () => form.reset() },
          );
        }}
      >
        <TextInput
          name="username"
          placeholder="Username"
          required
          className="flex-1 sm:max-w-xs"
          {...noAutofill}
        />
        <Select name="role" defaultValue="write" aria-label="Role">
          <option value="read">Read</option>
          <option value="write">Write</option>
          <option value="admin">Admin</option>
        </Select>
        <Button variant="primary" disabled={set.isPending}>
          Add
        </Button>
      </form>
      <div className="mt-3">
        <FormError
          message={set.error?.message ?? remove.error?.message ?? ""}
        />
      </div>
    </section>
  );
}
