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
