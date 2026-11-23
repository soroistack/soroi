import { api } from "../app/api";
import { Button } from "../ui/Button";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";

export function AccountSection({ user }: { user: { username: string; email: string; isAdmin: boolean } }) {
  const rows = [
    ["Username", user.username],
    ["Email", user.email],
    ["Role", user.isAdmin ? "Instance admin" : "Member"],
  ];
  return (
    <section>
      <SectionHeader title="Account" />
      <dl className={`${panel} divide-y divide-line text-sm`}>
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:px-5">
            <dt className="text-fg-muted sm:w-32">{label}</dt>
            <dd className="break-all text-fg">{value}</dd>
          </div>
        ))}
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
