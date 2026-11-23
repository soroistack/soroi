import { api } from "../app/api";
import { Button } from "../ui/Button";
import { SectionHeader } from "../ui/SectionHeader";

export function AccountSection({ user }: { user: { username: string; email: string; isAdmin: boolean } }) {
  return (
    <section>
      <SectionHeader title="Account" />
      <dl className="divide-y divide-line rounded-lg border border-line bg-panel text-sm">
        <div className="flex px-4 py-3">
          <dt className="w-32 text-muted">Username</dt>
          <dd>{user.username}</dd>
        </div>
        <div className="flex px-4 py-3">
          <dt className="w-32 text-muted">Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div className="flex px-4 py-3">
          <dt className="w-32 text-muted">Role</dt>
          <dd>{user.isAdmin ? "Instance admin" : "Member"}</dd>
        </div>
      </dl>
      <Button
        className="mt-6"
        onClick={async () => {
          await api("POST", "/api/logout");
          location.href = "/";
        }}
      >
        Log out
      </Button>
    </section>
  );
}
