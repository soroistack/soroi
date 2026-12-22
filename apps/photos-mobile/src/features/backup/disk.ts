import { File, Paths } from "expo-file-system";

// Small JSON files in the app's documents folder. The background task reads them too.

export function readJson<T>(name: string, fallback: T): T {
  const file = new File(Paths.document, name);
  if (!file.exists) return fallback;
  try {
    return JSON.parse(file.textSync()) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(name: string, value: unknown) {
  new File(Paths.document, name).writeSync(JSON.stringify(value));
}

export function removeJson(name: string) {
  const file = new File(Paths.document, name);
  if (file.exists) file.delete();
}
