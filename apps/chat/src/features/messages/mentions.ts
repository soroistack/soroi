// Mentions are stored as <@user-id> in the message body. People type and read @Name.

export type MentionPerson = { userId: string; name: string; email: string };

const TOKEN =
  /<@([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})>/g;

export function mentionLabel(person: { name: string; email: string }) {
  return person.name.trim() || person.email.split("@")[0]!;
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Turns @Name, @e-mail and @e-mail-name of workspace members into <@id>.
 * Longer names go first, so "@Mari Tamm" wins over "@Mari". A name must end at a space,
 * punctuation or the end of the text: "@Marika" is not "@Mari". "_" around a name is italic.
 * Code and web addresses stay as they are.
 */
export function encodeMentions(body: string, people: MentionPerson[]) {
  const labels = people
    .flatMap((person) => [
      { userId: person.userId, label: person.name.trim() },
      { userId: person.userId, label: person.email },
      { userId: person.userId, label: person.email.split("@")[0]! },
    ])
    .filter((item) => item.label.length > 0)
    .sort((a, b) => b.label.length - a.label.length);
  if (!labels.length) return body;
  const byLabel = new Map<string, string>();
  for (const item of labels) {
    const key = item.label.toLowerCase();
    if (!byLabel.has(key)) byLabel.set(key, item.userId);
  }
  const pattern = new RegExp(
    `(\`{3}[\\s\\S]*?\`{3}|\`[^\`\\n]+\`|https?://[^\\s<>]+)|(^|[^\\p{L}\\p{N}_<]|(?<![\\p{L}\\p{N}])_)@(${[...byLabel.keys()].map(escapeRegExp).join("|")})(?![\\p{L}\\p{N}@]|_[\\p{L}\\p{N}_])`,
    "giu",
  );
  return body.replace(
    pattern,
    (match, kept: string | undefined, before: string, label: string) => {
      const userId = kept ? null : byLabel.get(label.toLowerCase());
      return userId ? `${before}<@${userId}>` : match;
    },
  );
}

/** The people a body mentions, each once, in order. */
export function mentionedIds(body: string) {
  return [...new Set([...body.matchAll(TOKEN)].map((match) => match[1]!))];
}

/** The body as people typed it: <@id> back to @Name. A null name keeps the token. */
export function decodeMentions(
  body: string,
  nameOf: (userId: string) => string | null,
) {
  return body.replace(TOKEN, (token, userId: string) => {
    const name = nameOf(userId);
    return name === null ? token : `@${name}`;
  });
}
