import type { Viewer } from "~/features/accounts/accounts";
import { useRouter } from "@tanstack/react-router";
import { logOut } from "~/features/accounts/auth-actions";
import { Button } from "~/ui/Button";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

export function AccountSection({ viewer }: { viewer: Viewer }) {
  const router = useRouter();
  const rows = [
    ["Username", viewer.username],
    ["Email", viewer.email],
    ["Role", viewer.isAdmin ? "Instance admin" : "Member"],
  ];
  return (
    <section>
      <SectionHeader title="Account" />
      <dl className={`${panel} divide-line divide-y text-sm`}>
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:px-5"
          >
            <dt className="text-fg-muted sm:w-32">{label}</dt>
            <dd className="text-fg break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <Button
        className="mt-6"
        onClick={async () => {
          await logOut();
          await router.invalidate();
          await router.navigate({ to: "/" });
        }}
      >
        Log out
      </Button>
    </section>
  );
}
