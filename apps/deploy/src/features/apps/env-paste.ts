import { envKeySchema, envValueSchema } from "~/features/apps/apps";

// Reads pasted .env text. Problems name line numbers and keys only, never values.
export function parseEnvPaste(text: string) {
  const vars: Record<string, string> = {};
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const assignment = line.replace(/^export\s+/, "");
    const equals = assignment.indexOf("=");
    if (equals <= 0) {
      problems.push(`Line ${index + 1} has no NAME=value.`);
      return;
    }
    const key = assignment.slice(0, equals).trim();
    let value = assignment.slice(equals + 1).trim();
    const quote = value[0];
    if (
      (quote === '"' || quote === "'") &&
      value.endsWith(quote) &&
      value.length >= 2
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "");
    }
    // Dokkr sets PORT to the app's port. A pasted PORT would make the app listen where nothing routes.
    if (key === "PORT") {
      problems.push(
        `Line ${index + 1}: PORT is skipped. Soroi Deploy sets it to the app's port.`,
      );
      return;
    }
    if (!envKeySchema.safeParse(key).success) {
      problems.push(`Line ${index + 1}: ${key} is not a valid name.`);
      return;
    }
    if (!envValueSchema.safeParse(value).success) {
      problems.push(`Line ${index + 1}: the value of ${key} is too long.`);
      return;
    }
    vars[key] = value;
  });
  return { vars, problems };
}
