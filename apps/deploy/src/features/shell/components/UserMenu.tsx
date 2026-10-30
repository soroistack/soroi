import { useMatch, useNavigate, useRouter } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { authClient } from "~/features/accounts/auth-client";
import { navItemsIn } from "~/features/shell/nav-items";
import { DropdownMenu } from "~/ui/DropdownMenu";

// Audit log, Agents and Settings live here instead of the sidebar.
const ACCOUNT_ITEMS = navItemsIn("account");

function initialsOf(name: string) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

export function UserMenu() {
  const navigate = useNavigate();
  const router = useRouter();
  const user = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user,
  });

  const signOut = async () => {
    await authClient.signOut();
    await router.invalidate();
    await navigate({ to: "/sign-in" });
  };

  return (
    <DropdownMenu
      trigger={
        <button
          type="button"
          aria-label="Account menu"
          className="border-line-strong bg-raised/60 text-fg-muted hover:border-ion/50 data-popup-open:border-ion/60 grid size-9 cursor-pointer place-items-center rounded-full border font-mono text-xs transition-[border-color,box-shadow]"
        >
          {user ? initialsOf(user.name) : "·"}
        </button>
      }
      items={[
        { kind: "label", label: user ? user.email : "Signed in" },
        ...ACCOUNT_ITEMS.map((item) => ({
          label: item.label,
          icon: item.icon,
          onSelect: () => void navigate({ to: item.to }),
        })),
        { kind: "separator" },
        { label: "Sign out", icon: LogOut, onSelect: () => void signOut() },
      ]}
    />
  );
}
