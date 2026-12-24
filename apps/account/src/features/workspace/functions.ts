// Server functions for the Workspace page. Each call acts on the session's active workspace.
import type { MemberColorId } from "@soroi/suite";
import { assignMemberColors, isMemberColor } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { memberColorRows } from "~/features/workspace/server/member-colors";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";
import { isSameOrigin } from "~/platform/same-origin";

export const getWorkspace = createServerFn().handler(async () => {
  const [current, members, emails] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.members(),
    auth.account.emails(),
  ]);
  if (!current) throw new Error("forbidden");
  const user = await auth.user();
  const [rows, own] = await Promise.all([
    memberColorRows(current.workspace.id),
    user
      ? pool.query<{ name: string | null; email: string | null }>(
          "select name, email from auth.members where workspace_id = $1 and user_id = $2",
          [current.workspace.id, user.id],
        )
      : null,
  ]);
  const colors = assignMemberColors(current.workspace.id, rows);
  const picked = rows.find((row) => row.userId === user?.id)?.color;
  return {
    workspace: current.workspace,
    role: current.role,
    meId: user?.id ?? null,
    myColor: {
      picked: isMemberColor(picked) ? picked : null,
      shown: (user && colors.get(user.id)) ?? null,
    },
    myName: {
      own: own?.rows[0]?.name ?? null,
      account: user?.name ?? null,
    },
    myEmail: {
      picked: own?.rows[0]?.email ?? null,
      main: emails.main,
      extra: emails.extra,
    },
    members: members.map((member) => ({
      id: member.user.id,
      name: member.user.name,
      email: member.user.email,
      role: member.role,
      color: colors.get(member.user.id) ?? null,
    })),
  };
});

// The person's own colour in the active workspace. null goes back to the automatic colour.
export const setMyColor = createServerFn({ method: "POST" })
  .validator((data: { color: MemberColorId | null }) => {
    if (data.color !== null && !isMemberColor(data.color))
      throw new Error("Unknown colour");
    return data;
  })
  .handler(async ({ data }) => {
    const [user, current] = await Promise.all([
      auth.user(),
      auth.workspaces.current(),
    ]);
    if (!user || !current) throw new Error("forbidden");
    await pool.query(
      "update auth.members set color = $1 where workspace_id = $2 and user_id = $3",
      [data.color, current.workspace.id, user.id],
    );
    return { ok: true as const };
  });

// The person's own name in the active workspace. An empty name goes back to the account name.
export const setMyName = createServerFn({ method: "POST" })
  .validator((data: { name: string }) => data)
  .handler(async ({ data }) => {
    if (!isSameOrigin())
      return { ok: false as const, error: "forbidden_origin" as const };
    const [user, current] = await Promise.all([
      auth.user(),
      auth.workspaces.current(),
    ]);
    if (!user || !current)
      return { ok: false as const, error: "not_signed_in" as const };
    const name = data.name.trim();
    if (name.length > 200)
      return { ok: false as const, error: "invalid_input" as const };
    await pool.query(
      "update auth.members set name = $1 where workspace_id = $2 and user_id = $3",
      [name || null, current.workspace.id, user.id],
    );
    return { ok: true as const };
  });

// The confirmed e-mail that people in the active workspace see. null follows the main one.
export const setMyEmail = createServerFn({ method: "POST" })
  .validator((data: { email: string | null }) => data)
  .handler(({ data }) => auth.workspaces.setEmail(data));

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
