import type { ThreadView } from "~/features/threads/server/service";

const short = (person: { name: string; address: string }) =>
  person.name || person.address;

/** "Liis Kask, me" in the inbox, "To Liis Kask" in Sent. */
export function peopleLine(
  thread: Pick<ThreadView, "people" | "sentTo">,
  sent = false,
) {
  if (sent && thread.sentTo.length > 0)
    return `To ${thread.sentTo.map(short).join(", ")}`;
  const { people } = thread;
  if (people.length === 1) {
    const only = people[0]!;
    return only.me ? "Me" : short(only) || "Unknown sender";
  }
  return people
    .map((person) =>
      person.me ? "me" : (short(person).split(/[\s@]/)[0] ?? ""),
    )
    .join(", ");
}
