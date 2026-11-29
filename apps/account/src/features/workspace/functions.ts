// Server functions for the Workspace page. Each call acts on the session's active workspace.
import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/platform/auth";

export const getWorkspace = createServerFn().handler(async () => {
  const [current, members] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.members(),
  ]);
  if (!current) throw new Error("forbidden");
  const user = await auth.user();
  return {
    workspace: current.workspace,
    role: current.role,
    meId: user?.id ?? null,
    members: members.map((member) => ({
      id: member.user.id,
      name: member.user.name,
      email: member.user.email,
      role: member.role,
    })),
  };
});

// After the active workspace is gone, the session moves to the next one, so the apps keep working.
async function moveToNextWorkspace() {
  const [next] = await auth.workspaces.list();
  if (!next) return "/welcome";
  await auth.workspaces.switch({ workspaceId: next.workspace.id });
  return "/";
}

export const renameWorkspace = createServerFn({ method: "POST" })
  .validator((data: { name: string }) => data)
  .handler(({ data }) => auth.workspaces.rename({ name: data.name }));

// The old owner becomes an admin.
export const transferOwnership = createServerFn({ method: "POST" })
  .validator((data: { userId: string }) => data)
  .handler(({ data }) => auth.workspaces.transferOwnership(data));

export const leaveWorkspace = createServerFn({ method: "POST" }).handler(
  async () => {
    const result = await auth.workspaces.leave();
    if (!result.ok) return result;
    return { ok: true as const, next: await moveToNextWorkspace() };
  },
);

// Deletes the workspace's data in every app, because their tables cascade from it.
export const deleteWorkspace = createServerFn({ method: "POST" }).handler(
  async () => {
    const result = await auth.workspaces.delete();
    if (!result.ok) return result;
    return { ok: true as const, next: await moveToNextWorkspace() };
  },
);
