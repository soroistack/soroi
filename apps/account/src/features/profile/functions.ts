// Server functions for the Profile page.
import type { OAuthProviderId } from "@soroi/auth";
import { createServerFn } from "@tanstack/react-start";
import { auth, emailEnabled, googleEnabled } from "~/platform/auth";
import { pool } from "~/platform/db";
import { isSameOrigin } from "~/platform/same-origin";

type Password = { password?: string };

export const getProfile = createServerFn().handler(async () => {
  const [user, linked] = await Promise.all([
    auth.user(),
    auth.account.linked(),
  ]);
  if (!user) throw new Error("not_signed_in");
  return {
    user: {
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    },
    hasPassword: linked.hasPassword,
    accounts: linked.accounts,
    googleEnabled,
    emailEnabled,
  };
});

// @soroi/auth has no call to change the name, so this writes the users row directly.
export const renameSelf = createServerFn({ method: "POST" })
  .validator((data: { name: string }) => data)
  .handler(async ({ data }) => {
    if (!isSameOrigin())
      return { ok: false as const, error: "forbidden_origin" as const };
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "not_signed_in" as const };
    const name = data.name.trim();
    if (!name || name.length > 200)
      return { ok: false as const, error: "invalid_input" as const };
    await pool.query(
      "update auth.users set name = $2, updated_at = now() where id = $1::uuid",
      [user.id, name],
    );
    return { ok: true as const };
  });

// Sends a link to the new address. The change happens when it is opened while signed in.
export const changeEmail = createServerFn({ method: "POST" })
  .validator((data: Password & { email: string }) => data)
  .handler(({ data }) => auth.account.changeEmail(data));

// Signs out every other session of the user.
export const changePassword = createServerFn({ method: "POST" })
  .validator((data: { current?: string; next: string }) => data)
  .handler(({ data }) => auth.account.changePassword(data));

export const unlinkProvider = createServerFn({ method: "POST" })
  .validator((data: Password & { provider: OAuthProviderId }) => data)
  .handler(({ data }) => auth.account.unlink(data));

// Also deletes the workspaces the user owns alone.
export const deleteAccount = createServerFn({ method: "POST" })
  .validator((data: Password) => data)
  .handler(({ data }) => auth.account.delete(data));
