import type {
  Adapter,
  Result,
  Target,
} from "~/features/bridges/server/adapter";
import type { Db } from "~/platform/db";
import { and, asc, eq } from "drizzle-orm";
import { renderMessage } from "~/features/bridges/render-message";
import { avatarUrl } from "~/features/bridges/server/avatar";
import { sharedFileUrl } from "~/features/bridges/server/files";
import { bridgeMessage } from "~/features/bridges/server/schema";
import { attachment } from "~/features/files/server/schema";
import { workspaceMembers } from "~/features/members/server/members";
import { mentionLabel } from "~/features/messages/mentions";
import { messagePlainText } from "~/features/messages/message-text";
import { message } from "~/features/messages/server/schema";

function copiesOf(db: Db, bridgeId: string, messageId: string) {
  return db
    .select()
    .from(bridgeMessage)
    .where(
      and(
        eq(bridgeMessage.bridgeId, bridgeId),
        eq(bridgeMessage.messageId, messageId),
      ),
    )
    .orderBy(asc(bridgeMessage.part));
}

/**
 * Makes the outside copy of a Chat message match it: posts, edits and deletes as needed.
 * It works from the message as it is now, so running it again is safe.
 */
export async function syncMessage(
  db: Db,
  adapter: Adapter,
  target: Target,
  messageId: string,
): Promise<Result<null>> {
  const { link } = target;
  const done = { ok: true, value: null } as const;
  const [row] = await db
    .select()
    .from(message)
    .where(eq(message.id, messageId));
  if (!row) return done;
  const copies = await copiesOf(db, link.id, row.id);
  if (copies.some((copy) => copy.origin === "outside")) return done;
  // An edit of a message from before the link must not post it as new.
  if (!copies.length && row.createdAt < link.createdAt) return done;

  const people = await workspaceMembers(db, row.workspaceId);
  const nameOf = (id: string) => {
    const person = people.find((item) => item.userId === id);
    return person ? mentionLabel(person) : "Former member";
  };
  const files = await db
    .select({ id: attachment.id, name: attachment.name })
    .from(attachment)
    .where(eq(attachment.messageId, row.id))
    .orderBy(asc(attachment.createdAt));
  const body = [
    row.body,
    ...files.map(
      (file) =>
        `[${file.name.replace(/[[\]\n]/g, " ").trim() || "File"}](${sharedFileUrl(link.id, file.id)})`,
    ),
  ]
    .filter(Boolean)
    .join("\n");
  const texts = row.deletedAt
    ? []
    : renderMessage(body, adapter.dialect, nameOf);

  const name = row.botName ?? nameOf(row.authorId);
  const author = people.find((person) => person.userId === row.authorId);
  const sender = {
    name: row.botName ? `${name} (${row.via})` : name,
    // Icons on Chat's own domain need a login, so the service could not show them.
    iconUrl: row.botIconUrl?.startsWith("https://")
      ? row.botIconUrl
      : avatarUrl(name, author?.color),
  };

  let root = null;
  if (row.parentId) {
    const [copy] = await copiesOf(db, link.id, row.parentId);
    const [parent] = await db
      .select({ body: message.body })
      .from(message)
      .where(eq(message.id, row.parentId));
    if (copy && parent)
      root = {
        externalId: copy.externalId,
        threadId: copy.threadId,
        title: messagePlainText(parent.body, nameOf),
      };
  }

  for (const [part, text] of texts.entries()) {
    const copy = copies[part];
    if (copy) {
      const edited = await adapter.edit(target, copy, { text, sender });
      if (!edited.ok) return edited;
      continue;
    }
    const posted = await adapter.post(target, { text, sender, root });
    if (!posted.ok) return posted;
    await db.insert(bridgeMessage).values({
      bridgeId: link.id,
      messageId: row.id,
      origin: "chat",
      part,
      externalId: posted.value.externalId,
      threadId: posted.value.threadId,
    });
  }
  for (const copy of copies.slice(texts.length)) {
    const removed = await adapter.remove(target, copy);
    if (!removed.ok) return removed;
    await db.delete(bridgeMessage).where(eq(bridgeMessage.id, copy.id));
  }
  return done;
}
