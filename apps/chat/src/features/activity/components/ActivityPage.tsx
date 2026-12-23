import { Button, PageHeader } from "@soroi/ui";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { activityQuery } from "~/features/activity/activity-query";
import { shortStamp } from "~/features/clock/format";
import { useMembers } from "~/features/members/components/use-members";
import { AuthorAvatar } from "~/features/messages/components/AuthorAvatar";
import { messagePlainText } from "~/features/messages/message-text";
import { useRoomLink } from "~/features/personal/components/use-room-link";
import { useSpaceApi } from "~/features/personal/components/use-space-api";
import { useSession } from "~/features/session/components/use-session";

// Mentions, direct messages and replies in your threads, newest first.
export function ActivityPage() {
  const trpc = useSpaceApi();
  const roomLink = useRoomLink();
  const session = useSession();
  const { nameOf } = useMembers();
  const list = useSuspenseInfiniteQuery(activityQuery(trpc));
  const items = list.data.pages.flatMap((page) => page.items);
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader
          title="Activity"
          description="Mentions of you, direct messages and replies in your threads."
        />
        {items.length === 0 ? (
          <p className="text-fg-muted bg-surface/70 rounded-panel px-5 py-6 text-sm">
            Nothing yet. When someone mentions you, writes to you or replies in
            your thread, it shows here.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => {
              const reason = item.mentioned
                ? "mentioned you"
                : item.parentId
                  ? "replied in a thread"
                  : item.channelKind === "group"
                    ? "wrote"
                    : "wrote to you";
              return (
                <li key={item.id}>
                  <Link
                    {...roomLink(item.channelId, item.parentId ?? undefined)}
                    className="rounded-panel bg-surface/70 hover:bg-surface flex gap-3 px-4 py-3 transition-colors"
                  >
                    <AuthorAvatar message={item} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <p className="text-caption text-fg-muted">
                        <span className="text-fg font-semibold">
                          {item.botName ?? nameOf(item.authorId)}
                        </span>{" "}
                        {item.botName ? "(bot) " : ""}
                        {reason}
                        {item.channelKind === "channel"
                          ? ` in #${item.channelName}`
                          : item.channelKind === "group"
                            ? ` in ${item.channelName}`
                            : ""}
                        <span className="text-fg-subtle">
                          {" "}
                          · {shortStamp(item.createdAt, session.timeZone)}
                        </span>
                      </p>
                      <p className="line-clamp-4 text-sm leading-6 break-words whitespace-pre-wrap">
                        {messagePlainText(item.body, nameOf)}
                      </p>
                      {item.attachments.length ? (
                        <p className="text-fg-subtle text-caption">
                          {item.attachments.map((file) => file.name).join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {list.hasNextPage ? (
          <Button
            variant="ghost"
            className="self-center"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Show older
          </Button>
        ) : null}
      </div>
    </div>
  );
}
