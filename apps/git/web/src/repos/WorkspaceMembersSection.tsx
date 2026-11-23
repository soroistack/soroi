import { api } from "../app/api";
import { refresh } from "../app/router";
import type { WorkspaceMember } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";
import { Select } from "../ui/Select";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function WorkspaceMembersSection({ slug, members, canManage }: { slug: string; members: WorkspaceMember[]; canManage: boolean }) {
  const base = `/api/workspaces/${slug}/members`;
  const set = useAction(async (username: string, role: string, form?: HTMLFormElement) => {
    await api("PUT", base, { username, role });
    form?.reset();
    await refresh();
  });
  const remove = useAction(async (userId: number) => {
    await api("DELETE", `${base}/${userId}`);
    await refresh();
  });

  return (
    <section>
      <SectionHeader title="Members" description="Members create repositories in the workspace and push to all of them. Owners also manage members, runners and settings." />
      <ul className={`${panel} mb-4 divide-y divide-line`}>
        {members.map((m) => (
          <li key={m.userId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <Avatar name={m.username} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.username}</span>
            {canManage ? (
              <>
                <Select className="h-8 text-caption" value={m.role} onChange={(e) => set.run(m.username, e.target.value)} aria-label="Role">
                  <option value="member">Member</option>
                  <option value="owner">Owner</option>
                </Select>
                <Button size="sm" variant="danger" onClick={() => remove.run(m.userId)}>
                  Remove
                </Button>
              </>
            ) : (
              <Badge tone={m.role === "owner" ? "accent" : "neutral"}>{m.role === "owner" ? "Owner" : "Member"}</Badge>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            set.run(String(f.get("username")), String(f.get("role")), e.currentTarget);
          }}
        >
          <TextInput name="username" placeholder="Username" required className="flex-1 sm:max-w-xs" {...noAutofill} />
          <Select name="role" defaultValue="member" aria-label="Role">
            <option value="member">Member</option>
            <option value="owner">Owner</option>
          </Select>
          <Button variant="primary" disabled={set.busy}>
            Add
          </Button>
        </form>
      )}
      <div className="mt-3">
        <FormError message={set.error || remove.error} />
      </div>
    </section>
  );
}
