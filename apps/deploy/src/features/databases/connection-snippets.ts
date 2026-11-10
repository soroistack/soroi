// Shown in place of a password that Dokkr no longer holds.
export const PASSWORD_PLACEHOLDER = "YOUR_PASSWORD";

export interface ConnectionParts {
  host: string;
  port: number;
  database: string;
  user: string;
  // Null when the password is not on screen.
  password: string | null;
}

function userInfo(parts: ConnectionParts, mask: boolean) {
  const user = encodeURIComponent(parts.user);
  if (mask) return `${user}:•••`;
  return `${user}:${parts.password === null ? PASSWORD_PLACEHOLDER : encodeURIComponent(parts.password)}`;
}

export function connectionString(
  parts: ConnectionParts,
  options: { mask?: boolean; sslmode?: boolean } = {},
) {
  const base = `postgresql://${userInfo(parts, options.mask ?? false)}@${parts.host}:${parts.port}/${encodeURIComponent(parts.database)}`;
  return options.sslmode === false ? base : `${base}?sslmode=require`;
}

function quoted(value: string) {
  return JSON.stringify(value);
}

function phpString(value: string) {
  return `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;
}

// Ready-to-paste client code. The server uses a self-signed certificate, so clients encrypt
// without checking it, which is what sslmode=require means.
export function connectionSnippets(parts: ConnectionParts) {
  const uri = connectionString(parts);
  const password = parts.password ?? PASSWORD_PLACEHOLDER;
  return [
    { key: "psql", label: "psql", code: `psql ${quoted(uri)}` },
    {
      key: "node",
      label: "Node (pg)",
      // node-postgres reads sslmode=require as "verify the certificate", so the URL leaves it out.
      code: [
        'import pg from "pg";',
        "",
        "const pool = new pg.Pool({",
        `  connectionString: ${quoted(connectionString(parts, { sslmode: false }))},`,
        "  ssl: { rejectUnauthorized: false },",
        "});",
        "",
        'const { rows } = await pool.query("select now()");',
      ].join("\n"),
    },
    { key: "prisma", label: "Prisma", code: `DATABASE_URL=${quoted(uri)}` },
    {
      key: "php",
      label: "PHP (PDO)",
      code: [
        "$pdo = new PDO(",
        `    ${phpString(`pgsql:host=${parts.host};port=${parts.port};dbname=${parts.database};sslmode=require`)},`,
        `    ${phpString(parts.user)},`,
        `    ${phpString(password)},`,
        ");",
      ].join("\n"),
    },
    {
      key: "python",
      label: "Python",
      code: [
        "import psycopg",
        "",
        `with psycopg.connect(${quoted(uri)}) as conn:`,
        '    print(conn.execute("select now()").fetchone())',
      ].join("\n"),
    },
  ] as const;
}
