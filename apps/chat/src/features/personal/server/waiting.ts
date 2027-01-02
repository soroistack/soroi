import type { Account } from "~/features/personal/server/requests";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { personalChats } from "~/features/personal/server/chats";
import { receivedInvites } from "~/features/personal/server/groups";
import { receivedRequests } from "~/features/personal/server/requests";

export async function personalWaiting(
  db: DbOrTx,
  actor: Actor,
  account: Account,
) {
  const { directs } = await personalChats(db, actor);
  const requests = await receivedRequests(db, actor, account);
  const invites = await receivedInvites(db, actor);
  const asked = requests.length + invites.length;
  return { asked, total: asked + directs.filter((chat) => chat.unread).length };
}
