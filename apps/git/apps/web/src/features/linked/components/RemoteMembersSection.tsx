import type { RepoHeader } from "~/features/browse/browse";
import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { providerName } from "~/features/integrations/integrations";
import { RemoteMemberRow } from "~/features/linked/components/RemoteMemberRow";
import { memberRoles, membersTitle } from "~/features/linked/linked";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";
import { Select } from "~/ui/Select";
import { TextInput } from "~/ui/TextInput";

// The original's collaborators (GitHub) or members (GitLab). They are accounts on the provider, so they
// stay apart from PlainGit's own collaborators.
export function RemoteMembersSection({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const heading = useId();
  const linked = repo.linked;
  const target = { ns: repo.namespace, name: repo.name };
  // client-query: the list comes from GitHub or GitLab, so a slow or failing provider never blocks the page.
  const members = useQuery({
    ...trpc.linked.members.queryOptions(target),
    enabled: Boolean(linked),
    retry: false,
  });
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.linked.members.queryKey(target),
    });
  const set = useMutation(
    trpc.linked.setMember.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.linked.removeMember.mutationOptions({ onSuccess: refresh }),
  );
  if (!linked) return null;
  const name = providerName(linked.provider);
  const roles = memberRoles[linked.provider];
  const busy = set.isPending || remove.isPending;
  const error =
    set.error?.message ?? remove.error?.message ?? members.error?.message ?? "";

  return (
    <section aria-labelledby={heading}>
      <SectionHeader
        id={heading}
        title={membersTitle(linked.provider)}
        description={
          <>
            Accounts on {name}, not PlainGit users. Changes go to{" "}
            <span className="font-mono text-xs">{linked.path}</span> on {name}
            {members.data ? ` as ${members.data.actingAs}` : ""}.
            {linked.provider === "github" &&
              " A new collaborator gets an invitation to accept on GitHub."}
          </>
        }
      />
      {members.isPending && (
        <p className="text-caption text-fg-subtle mb-4">Loading from {name}</p>
      )}
      {members.data && members.data.members.length > 0 && (
        <ul className={`${panel} divide-line mb-4 divide-y`}>
          {members.data.members.map((m) => (
            <RemoteMemberRow
              key={`${m.id}:${m.invitationId}`}
              member={m}
              roles={roles}
              busy={busy}
              onRole={(role) =>
                set.mutate({
                  ...target,
                  id: m.pending ? "" : m.id,
                  invitationId: m.invitationId,
                  role,
                })
              }
              onRemove={() =>
                remove.mutate({
                  ...target,
                  id: m.id,
                  invitationId: m.invitationId,
                })
              }
            />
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
          placeholder={`${name} username`}
          required
          className="flex-1 sm:max-w-xs"
          {...noAutofill}
        />
        <Select
          name="role"
          defaultValue={linked.provider === "github" ? "push" : "30"}
          aria-label="Role"
        >
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
        <Button variant="primary" disabled={busy}>
          Add
        </Button>
      </form>
      <div className="mt-3">
        <FormError message={error} />
      </div>
    </section>
  );
}
