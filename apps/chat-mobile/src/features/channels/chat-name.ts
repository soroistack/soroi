import type { Channel } from "~/features/chat/types";

/** Who a direct message is with. You, in a note to yourself. */
export function otherPerson(channel: Channel, me: string) {
  return channel.people.find((id) => id !== me) ?? me;
}

export function chatName(
  channel: Channel,
  me: string,
  nameOf: (userId: string) => string,
) {
  if (channel.kind === "channel") return channel.name ?? "";
  const person = otherPerson(channel, me);
  return person === me ? `${nameOf(me)} (you)` : nameOf(person);
}
