import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { signOut } from "~/features/session/functions";
import { Avatar } from "~/ui/Avatar";

export function UserMenu({
  user,
}: {
  user: { email: string; name: string | null };
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <div className="flex items-center gap-1">
      <Link
        to="/profile"
        title="Your profile"
        className="rounded-control hover:bg-raised/70 flex min-w-0 items-center gap-2 p-1 lg:pr-2.5"
      >
        <Avatar name={user.name} email={user.email} />
        <span className="text-fg-muted hidden max-w-48 truncate text-sm lg:inline">
          {user.email}
        </span>
      </Link>
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        onClick={async () => {
          await signOut();
          queryClient.clear();
          await navigate({ to: "/login" });
        }}
        className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
