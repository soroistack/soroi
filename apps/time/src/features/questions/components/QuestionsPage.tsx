import { cn, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, MessageCircleQuestion } from "lucide-react";
import { formatDay, localDate } from "~/features/clock/zone";
import { useMembers } from "~/features/members/components/use-members";
import { questionSubject } from "~/features/questions/question-title";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function QuestionsPage({ status }: { status: "open" | "resolved" }) {
  const trpc = useTRPC();
  const { isAdmin, timeZone, user } = useSession();
  const { nameOf } = useMembers();
  const { data } = useSuspenseQuery(
    trpc.questions.list.queryOptions({ status }),
  );
  return (
    <>
      <PageHeader
        title="Questions"
        description={
          isAdmin
            ? "Ask about an entry from its window, or about a week from a person's page on Team."
            : "When an admin asks about your hours, the question shows up here. Fix the entry or answer."
        }
      />
      <div className="border-line flex gap-1 border-b">
        {(["open", "resolved"] as const).map((tab) => (
          <Link
            key={tab}
            to="/questions"
            search={{ status: tab === "open" ? undefined : tab }}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              status === tab
                ? "border-fg text-fg"
                : "text-fg-muted hover:text-fg border-transparent",
            )}
          >
            {tab === "open" ? "Open" : "Resolved"}
          </Link>
        ))}
      </div>
      {data.length === 0 ? (
        <p className="text-fg-muted py-10 text-center text-sm">
          {status === "open" ? "No open questions." : "No resolved questions."}
        </p>
      ) : (
        <ul className="rounded-panel border-line bg-surface divide-line divide-y overflow-hidden border">
          {data.map((item) => {
            const Icon =
              item.status === "resolved" ? CheckCircle2 : MessageCircleQuestion;
            const subject = questionSubject(
              item,
              item.personId === user.id ? null : nameOf(item.personId),
              item.entryStartedAt ? new Date(item.entryStartedAt) : null,
              timeZone,
            );
            return (
              <li key={item.id}>
                <Link
                  to="/questions/$questionId"
                  params={{ questionId: item.id }}
                  className="hover:bg-raised/40 flex items-start gap-3 px-4 py-3"
                >
                  <Icon
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      item.unread ? "text-accent" : "text-fg-subtle",
                    )}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span
                      className={cn(
                        "text-sm",
                        item.unread ? "font-semibold" : "font-medium",
                      )}
                    >
                      {subject}
                    </span>
                    <span className="text-fg-muted truncate text-sm">
                      {item.firstMessage}
                    </span>
                  </div>
                  <div className="text-fg-subtle text-caption flex shrink-0 flex-col items-end gap-0.5">
                    <span>
                      {formatDay(localDate(item.activityAt, timeZone))}
                    </span>
                    <span>
                      {item.messages === 1
                        ? "1 message"
                        : `${item.messages} messages`}
                    </span>
                  </div>
                  {item.unread ? (
                    <span className="bg-accent mt-1.5 size-2 shrink-0 rounded-full">
                      <span className="sr-only">New</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
