import { Avatar } from "@soroi/ui";
import { formatDay, localDate, localTime } from "~/features/clock/zone";
import { useMembers } from "~/features/members/components/use-members";

export function MessageItem({
  message,
  timeZone,
}: {
  message: { authorId: string; body: string; createdAt: Date };
  timeZone: string;
}) {
  const { nameOf, members } = useMembers();
  const author = members.find((member) => member.userId === message.authorId);
  return (
    <li className="flex gap-3">
      <Avatar name={nameOf(message.authorId)} email={author?.email ?? ""} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm">
          <span className="font-medium">{nameOf(message.authorId)}</span>{" "}
          <span className="text-fg-subtle text-caption">
            {formatDay(localDate(message.createdAt, timeZone))}{" "}
            {localTime(message.createdAt, timeZone)}
          </span>
        </span>
        <p className="rounded-control bg-raised/50 px-3 py-2 text-sm break-words whitespace-pre-wrap">
          {message.body}
        </p>
      </div>
    </li>
  );
}
