import type { SessionData } from "~/features/session/functions";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronsUpDown } from "lucide-react";
import { switchWorkspace } from "~/features/session/functions";
import { accountUrl } from "~/platform/account-links";

const NEW_WORKSPACE = "new";

export function WorkspaceSwitcher({ session }: { session: SessionData }) {
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function choose(value: string) {
    if (value === NEW_WORKSPACE)
      return window.location.assign(accountUrl("/welcome"));
    await switchWorkspace({ data: { workspaceId: value } });
    queryClient.clear();
    await router.invalidate();
    await navigate({ to: "/" });
  }

  return (
    <label className="rounded-control hover:bg-raised/70 relative flex min-w-0 items-center gap-1.5 px-2 py-1 text-sm font-medium">
      <span className="sr-only">Workspace</span>
      <span className="max-w-40 truncate">{session.workspace?.name}</span>
      <ChevronsUpDown className="text-fg-subtle size-3.5 shrink-0" />
      <select
        value={session.workspace?.id}
        onChange={(event) => void choose(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {session.workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
        <option value={NEW_WORKSPACE}>New workspace…</option>
      </select>
    </label>
  );
}
