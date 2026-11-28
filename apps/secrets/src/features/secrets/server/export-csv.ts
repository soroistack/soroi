import type { SecretKind } from "~/features/secrets/secret-kinds";

export const EXPORT_FORMATS = ["1password", "bitwarden"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type ExportRow = {
  kind: SecretKind;
  name: string;
  url: string | null;
  username: string | null;
  fields: Record<string, string>;
};

function cell(value: string | null | undefined) {
  const text = value ?? "";
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function line(values: (string | null | undefined)[]) {
  return values.map(cell).join(",");
}

// Logins and API keys become login items. Env files and notes go into the notes column.
function split(row: ExportRow) {
  const password = row.fields.password ?? row.fields.value ?? "";
  const body = row.fields.content ?? row.fields.text ?? "";
  const notes = [body, row.fields.notes ?? ""].filter(Boolean).join("\n\n");
  return { password, notes };
}

// Column names follow each manager's CSV import docs.
export function toCsv(format: ExportFormat, rows: ExportRow[]) {
  if (format === "1password") {
    return [
      line(["Title", "Website", "Username", "Password", "Notes"]),
      ...rows.map((row) => {
        const { password, notes } = split(row);
        return line([row.name, row.url, row.username, password, notes]);
      }),
    ].join("\n");
  }
  return [
    line([
      "folder",
      "favorite",
      "type",
      "name",
      "notes",
      "fields",
      "reprompt",
      "login_uri",
      "login_username",
      "login_password",
      "login_totp",
    ]),
    ...rows.map((row) => {
      const { password, notes } = split(row);
      const isLogin = row.kind === "login" || row.kind === "api_key";
      return line([
        "",
        "",
        isLogin ? "login" : "note",
        row.name,
        notes,
        "",
        "",
        isLogin ? row.url : "",
        isLogin ? row.username : "",
        isLogin ? password : "",
        "",
      ]);
    }),
  ].join("\n");
}
