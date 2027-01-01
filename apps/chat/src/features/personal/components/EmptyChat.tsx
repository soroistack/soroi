import { MessageCircle } from "lucide-react";
import { useSession } from "~/features/session/components/use-session";
import { accountUrl } from "~/platform/account-links";

// Beside the list while no chat is open. Phones show only the list.
export function EmptyChat() {
  const { workspace } = useSession();
  return (
    <div className="bg-canvas flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <span className="bg-raised text-fg-subtle grid size-16 place-items-center rounded-full">
        <MessageCircle className="size-7" />
      </span>
      <h1 className="text-fg-muted text-sm">Pick a chat</h1>
      {workspace ? null : (
        <a
          href={accountUrl("/welcome")}
          className="text-accent text-sm font-medium hover:underline"
        >
          Make a workspace for a team
        </a>
      )}
    </div>
  );
}
