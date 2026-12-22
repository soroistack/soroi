import { Directory, File, Paths } from "expo-file-system";

// JSON files in the app's documents folder.
const folder = () => new Directory(Paths.document, "chat");

function fileOf(name: string) {
  return new File(folder(), `${name}.json`);
}

export function readJson<T>(name: string): T | null {
  const file = fileOf(name);
  if (!file.exists) return null;
  try {
    return JSON.parse(file.textSync()) as T;
  } catch {
    return null;
  }
}

export function writeJson(name: string, value: unknown) {
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  fileOf(name).writeSync(JSON.stringify(value));
}

export function removeJson(name: string) {
  const file = fileOf(name);
  if (file.exists) file.delete();
}

export function wipeAll() {
  const dir = folder();
  if (dir.exists) dir.delete();
}
