type Database = {
  query(sql: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
};

/**
 * The person's confirmed e-mails besides the main one, for apps that keep invites by e-mail.
 * Empty until Account's release adds the table and the app's right to read it.
 */
export async function readExtraEmails(database: Database, userId: string): Promise<string[]> {
  try {
    const { rows } = await database.query("select email from auth.user_emails where user_id = $1::uuid", [userId]);
    return rows.map((row) => String(row.email));
  } catch {
    return [];
  }
}

/** The account that has this address as a confirmed extra e-mail, or null. The address must be in lower case. */
export async function extraEmailOwner(database: Database, email: string): Promise<string | null> {
  try {
    const { rows } = await database.query("select user_id::text from auth.user_emails where email = $1", [email]);
    return rows[0] ? String(rows[0].user_id) : null;
  } catch {
    return null;
  }
}
