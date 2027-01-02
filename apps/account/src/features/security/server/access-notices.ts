import type { EmailConfig } from "@soroi/auth";
import type pg from "pg";
import { renderEmail } from "@soroi/suite/email";

export type AccessNotice = {
  kind: "agent" | "app" | "git_token" | "ssh_key" | "runner";
  name: string;
};

const LINES: Record<AccessNotice["kind"], (name: string) => string> = {
  agent: (name) => `The agent "${name}" was connected.`,
  app: (name) => `The app "${name}" signed in.`,
  git_token: (name) => `The access token "${name}" was made in Soroi Git.`,
  ssh_key: (name) => `The SSH key "${name}" was added in Soroi Git.`,
  runner: (name) => `The runner "${name}" was added in Soroi Git.`,
};

export function accessNoticeEmail(notices: AccessNotice[], baseUrl: string) {
  return renderEmail({
    app: "Soroi",
    subject: "New access to your Soroi account",
    mark: "access",
    body: [
      ...notices.map(({ kind, name }) => LINES[kind](name)),
      "If this was you, there is nothing to do. If not, remove the access, change your password and sign out the other devices.",
      { button: "Check your account", url: `${baseUrl}/security` },
    ],
  });
}

async function sendNext(pool: pg.Pool, email: EmailConfig, baseUrl: string) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<AccessNotice & { user_id: string }>(
      `delete from mcp.access_notices
       where user_id = (select user_id from mcp.access_notices order by created_at limit 1)
       returning user_id, kind, name`,
    );
    const userId = rows[0]?.user_id;
    if (!userId) {
      await client.query("rollback");
      return false;
    }
    const user = await client.query<{ email: string }>(
      "select email from auth.users where id = $1",
      [userId],
    );
    const to = user.rows[0]?.email;
    if (to)
      await email.send({
        from: email.from,
        to,
        ...accessNoticeEmail(rows, baseUrl),
      });
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function sendAccessNotices(
  pool: pg.Pool,
  email: EmailConfig | false,
  baseUrl: string,
) {
  await pool.query(
    "delete from mcp.access_notices where created_at < now() - interval '1 day'",
  );
  if (!email) return;
  while (await sendNext(pool, email, baseUrl));
}
