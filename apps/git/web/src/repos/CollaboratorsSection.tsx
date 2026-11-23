import { api } from "../app/api";
import { refresh } from "../app/router";
import type { Collaborator, RepoContext } from "../app/types";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

const roleSelect = "h-8 rounded-md border border-line-strong bg-panel px-2 text-sm focus:border-accent focus:outline-none";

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
        <ul className="mb-4 divide-y divide-line rounded-lg border border-line bg-panel">
          {collaborators.map((c) => (
            <li key={c.userId} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex-1 text-sm font-medium">{c.username}</span>
              <select className={roleSelect} value={c.role} onChange={(e) => set.run(c.username, e.target.value)} aria-label="Role">
                <option value="read">Read</option>
                <option value="write">Write</option>
                <option value="admin">Admin</option>
              </select>
              <Button size="sm" variant="danger" onClick={() => remove.run(c.userId)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          set.run(String(f.get("username")), String(f.get("role")), e.currentTarget);
        }}
      >
        <TextInput name="username" placeholder="Username" required className="max-w-xs" />
        <select name="role" defaultValue="write" className={roleSelect} aria-label="Role">
          <option value="read">Read</option>
          <option value="write">Write</option>
          <option value="admin">Admin</option>
        </select>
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
