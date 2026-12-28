// Server functions for the Profile page.
import type { TimeFormat } from "@soroi/suite";
import { timeFormatOf } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { auth, emailEnabled } from "~/platform/auth";
import { pool } from "~/platform/db";
import { isSameOrigin } from "~/platform/same-origin";

type Password = { password?: string };

export const getProfile = createServerFn().handler(async () => {
  const [user, linked, emails] = await Promise.all([
    auth.user(),
    auth.account.linked(),
    auth.account.emails(),
  ]);
  if (!user) throw new Error("not_signed_in");
  const [prefs, shownIn] = await Promise.all([
    pool.query<{ time_format: string | null }>(
      "select time_format from auth.users where id = $1::uuid",
      [user.id],
    ),
    pool.query<{ workspace: string; email: string }>(
      `select w.name as workspace, coalesce(m.email, u.email) as email
       from auth.members m join auth.workspaces w on w.id = m.workspace_id
       join auth.users u on u.id = m.user_id
       where m.user_id = $1::uuid order by w.created_at`,
      [user.id],
    ),
  ]);
  return {
    user: {
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    },
    emails,
    shownIn: shownIn.rows,
    timeFormat: timeFormatOf(prefs.rows[0]?.time_format),
    hasPassword: linked.hasPassword,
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

// @soroi/auth has no user settings, so this writes the users row directly. Every app reads it.
export const setTimeFormat = createServerFn({ method: "POST" })
  .validator((data: { timeFormat: TimeFormat }) => ({
    timeFormat: timeFormatOf(data.timeFormat),
  }))
  .handler(async ({ data }) => {
    if (!isSameOrigin())
      return { ok: false as const, error: "forbidden_origin" as const };
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "not_signed_in" as const };
    await pool.query(
      "update auth.users set time_format = $2, updated_at = now() where id = $1::uuid",
      [user.id, data.timeFormat],
    );
    return { ok: true as const };
  });

// Sends a link to the address. It joins the account when the link is opened while signed in, then `next` opens.
export const addEmail = createServerFn({ method: "POST" })
  .validator((data: Password & { email: string; next: string }) => data)
  .handler(({ data }) => auth.account.addEmail(data));

export const makeMainEmail = createServerFn({ method: "POST" })
  .validator((data: Password & { email: string }) => data)
  .handler(({ data }) => auth.account.makeMainEmail(data));

export const removeEmail = createServerFn({ method: "POST" })
  .validator((data: Password & { email: string }) => data)
  .handler(({ data }) => auth.account.removeEmail(data));

// Also deletes the workspaces the user owns alone.
export const deleteAccount = createServerFn({ method: "POST" })
  .validator((data: Password) => data)
  .handler(({ data }) => auth.account.delete(data));
