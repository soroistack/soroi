export type ChangeDay = { date: string; changes: { kind: "new" | "fix"; text: string }[] };

// The images workflow writes changelog.json into the app's folder before the build
// (packages/ui/scripts/changelog.ts). Without the file there are no days.
const files = import.meta.glob<ChangeDay[]>("/changelog.json", { eager: true, import: "default" });

export const changeDays = Object.values(files)[0] ?? [];
