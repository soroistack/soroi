import { api } from "../app/api";
import { refresh } from "../app/router";
import type { Collaborator, RepoContext } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";
import { Select } from "../ui/Select";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function CollaboratorsSection({ repo, collaborators }: { repo: RepoContext; collaborators: Collaborator[] }) {
  const base = `/api/repos/${repo.namespace}/${repo.name}/collaborators`;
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
      <SectionHeader title="Collaborators" description="Read can clone. Write can push. Admin can change these settings." />
      {collaborators.length > 0 && (
        <ul className={`${panel} mb-4 divide-y divide-line`}>
          {collaborators.map((c) => (
            <li key={c.userId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
              <Avatar name={c.username} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.username}</span>
              <Select className="h-8 text-caption" value={c.role} onChange={(e) => set.run(c.username, e.target.value)} aria-label="Role">
                <option value="read">Read</option>
                <option value="write">Write</option>
                <option value="admin">Admin</option>
              </Select>
              <Button size="sm" variant="danger" onClick={() => remove.run(c.userId)}>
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
          const f = new FormData(e.currentTarget);
          set.run(String(f.get("username")), String(f.get("role")), e.currentTarget);
        }}
      >
        <TextInput name="username" placeholder="Username" required className="flex-1 sm:max-w-xs" {...noAutofill} />
        <Select name="role" defaultValue="write" aria-label="Role">
          <option value="read">Read</option>
          <option value="write">Write</option>
          <option value="admin">Admin</option>
        </Select>
        <Button variant="primary" disabled={set.busy}>
          Add
        </Button>
      </form>
      <div className="mt-3">
        <FormError message={set.error || remove.error} />
      </div>
    </section>
  );
}
