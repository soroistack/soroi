// Workspace emojis are typed and stored as :name:. Shared by the browser, the server and the MCP tools.

export const EMOJI_NAME = /^[a-z0-9][a-z0-9_+-]{1,31}$/;
export const MAX_EMOJI_SIZE = 256 * 1024;
export const EMOJI_TYPES = ["image/png", "image/gif", "image/webp"] as const;
export const MAX_WORKSPACE_EMOJIS = 1000;
export const MAX_REACTIONS = 20;

const CUSTOM = /^:([a-z0-9][a-z0-9_+-]{1,31}):$/;

// Built with RegExp: the "v" flag is newer than the TypeScript target.
const SINGLE_EMOJI = new RegExp("^\\p{RGI_Emoji}$", "v");

/** A name people can type, from a file name: "Party Parrot.gif" is "party_parrot". */
export function nameFromFile(fileName: string) {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  return base
    .replace(/\.[^.]*$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_+-]+/g, "_")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/_+$/, "")
    .slice(0, 32);
}

/** The name as it is stored, from what a person typed. */
export function cleanName(name: string) {
  return name.trim().replace(/^:|:$/g, "").toLowerCase();
}

/** What is wrong with each name of a list that is added together, or null. */
export function nameProblems(names: string[], taken: ReadonlySet<string>) {
  const clean = names.map(cleanName);
  return clean.map((name, i) => {
    if (!EMOJI_NAME.test(name))
      return "Use 2 to 32 characters: lowercase letters, digits, _, + and -.";
    if (taken.has(name)) return `:${name}: is taken.`;
    if (clean.some((other, j) => j !== i && other === name))
      return `:${name}: is in this list twice.`;
    return null;
  });
}

/** The emoji name of a ":name:" reaction, or null for a standard emoji. */
export function customName(reaction: string) {
  return CUSTOM.exec(reaction)?.[1] ?? null;
}

/** True for one standard emoji character (with its joiners and skin tone) or a ":name:". */
export function isReactionShape(reaction: string) {
  return CUSTOM.test(reaction) || SINGLE_EMOJI.test(reaction);
}

export function emojiUrl(item: { id: string }) {
  return `/api/emojis/${item.id}`;
}
