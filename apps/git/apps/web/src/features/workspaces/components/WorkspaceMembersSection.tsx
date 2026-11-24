import { useMutation } from "@tanstack/react-query";
import { useRefreshWorkspace } from "~/features/workspaces/use-refresh-workspace";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";
import { Select } from "~/ui/Select";
import { TextInput } from "~/ui/TextInput";

interface Member {
  userId: string;
  username: string;
  role: "owner" | "member";
}

export function WorkspaceMembersSection({
  slug,
  members,
  canManage,
}: {
  slug: string;
  members: Member[];
  canManage: boolean;
}) {
  const trpc = useTRPC();
  const refresh = useRefreshWorkspace();
  const set = useMutation(
    trpc.workspaces.setMember.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.workspaces.removeMember.mutationOptions({ onSuccess: refresh }),
  );

  return (
    <section>
      <SectionHeader
        title="Members"
        description="Members create repositories in the workspace and push to all of them. Owners also manage members, runners and settings."
      />
      <ul className={`${panel} divide-line mb-4 divide-y`}>
        {members.map((m) => (
          <li
            key={m.userId}
            className="flex items-center gap-3 px-4 py-2.5 sm:px-5"
          >
            <Avatar name={m.username} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {m.username}
            </span>
            {canManage ? (
              <>
                <Select
                  className="text-caption h-8"
                  value={m.role}
                  onChange={(e) =>
                    set.mutate({
                      slug,
                      username: m.username,
                      role: e.target.value,
                    })
                  }
                  aria-label="Role"
                >
                  <option value="member">Member</option>
                  <option value="owner">Owner</option>
                </Select>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => remove.mutate({ slug, userId: m.userId })}
                >
                  Remove
                </Button>
              </>
            ) : (
              <Badge tone={m.role === "owner" ? "accent" : "neutral"}>
                {m.role === "owner" ? "Owner" : "Member"}
              </Badge>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            set.mutate(
              {
                slug,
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
          <Select name="role" defaultValue="member" aria-label="Role">
            <option value="member">Member</option>
            <option value="owner">Owner</option>
          </Select>
          <Button variant="primary" disabled={set.isPending}>
            Add
          </Button>
        </form>
      )}
      <div className="mt-3">
        <FormError
          message={set.error?.message ?? remove.error?.message ?? ""}
        />
      </div>
    </section>
  );
}
