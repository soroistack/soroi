import type { Reaction } from "~/features/messages/server/schema";

/** The list after a person adds (on) or takes back (off) one emoji. Shared by the server and the optimistic UI. */
export function applyReaction(
  list: Reaction[],
  userId: string,
  emoji: string,
  on: boolean,
): Reaction[] {
  const found = list.find((item) => item.emoji === emoji);
  if (on) {
    if (found?.userIds.includes(userId)) return list;
    if (found)
      return list.map((item) =>
        item === found ? { ...item, userIds: [...item.userIds, userId] } : item,
      );
    return [...list, { emoji, userIds: [userId] }];
  }
  if (!found?.userIds.includes(userId)) return list;
  return list
    .map((item) =>
      item === found
        ? { ...item, userIds: item.userIds.filter((id) => id !== userId) }
        : item,
    )
    .filter((item) => item.userIds.length > 0);
}
