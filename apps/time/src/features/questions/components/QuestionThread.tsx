import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { useNow } from "~/features/clock/components/use-now";
import { ChangeItem } from "~/features/entries/components/ChangeItem";
import { EntryDialog } from "~/features/entries/components/EntryDialog";
import { EntryListRow } from "~/features/entries/components/EntryListRow";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { useMembers } from "~/features/members/components/use-members";
import { MessageItem } from "~/features/questions/components/MessageItem";
import { questionSubject } from "~/features/questions/question-title";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

// The question, the entries it is about, and one timeline of messages and entry changes.
export function QuestionThread({ questionId }: { questionId: string }) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { isAdmin, timeZone, user } = useSession();
  const { nameOf } = useMembers();
  const { data } = useSuspenseQuery(
    trpc.questions.get.queryOptions({ questionId }),
  );
  const [body, setBody] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow(data.entries.some((entry) => entry.endedAt === null));
  const onError = (error: { message: string }) => toast.error(error.message);
  const reply = useMutation(
    trpc.questions.reply.mutationOptions({
      onSuccess: async () => {
        setBody("");
        await refresh();
      },
      onError,
    }),
  );
  const setStatus = useMutation(
    trpc.questions.setStatus.mutationOptions({ onSuccess: refresh, onError }),
  );
  const { question } = data;
  const own = question.personId === user.id;
  const entry = data.entries[0];
  const subject = questionSubject(
    question,
    own ? null : nameOf(question.personId),
    question.entryId ? (entry?.startedAt ?? null) : null,
    timeZone,
  );
  const timeline = [
    ...data.messages.map((message) => ({
      kind: "message" as const,
      at: message.createdAt,
      message,
    })),
    ...data.changes.map((change) => ({
      kind: "change" as const,
      at: change.at,
      change,
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const open = data.entries.find((item) => item.id === openId) ?? null;
  const resolved = question.status === "resolved";

  return (
    <>
      <Link
        to="/questions"
        className="text-fg-muted hover:text-fg -mb-4 flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Questions
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight">
            {subject}
          </h1>
          <span
            className={cn(
              "text-sm",
              resolved ? "text-fg-subtle" : "text-accent",
            )}
          >
            {resolved
              ? `Resolved by ${nameOf(question.resolvedBy)}`
              : `Asked by ${question.askedBy === user.id ? "you" : nameOf(question.askedBy)}`}
          </span>
        </div>
        {isAdmin ? (
          <Button
            variant={resolved ? "ghost" : "secondary"}
            disabled={setStatus.isPending}
            onClick={() =>
              setStatus.mutate({
                questionId,
                status: resolved ? "open" : "resolved",
              })
            }
          >
            {resolved ? (
              <>
                <RotateCcw /> Open again
              </>
            ) : (
              <>
                <CheckCircle2 /> Mark resolved
              </>
            )}
          </Button>
        ) : null}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-fg-subtle text-caption font-medium">
          {question.entryId ? "The entry now" : "Entries in this period now"}
        </h2>
        {data.entries.length ? (
          <ul className="rounded-panel border-line bg-surface divide-line divide-y overflow-hidden border">
            {data.entries.map((item) => (
              <EntryListRow
                key={item.id}
                entry={item}
                now={now}
                timeZone={timeZone}
                onOpen={() => setOpenId(item.id)}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-panel border-line text-fg-muted border border-dashed px-4 py-4 text-sm">
            {question.entryId
              ? "The entry was deleted."
              : "No entries in this period."}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <ul className="flex flex-col gap-5">
          {timeline.map((item) =>
            item.kind === "message" ? (
              <MessageItem
                key={item.message.id}
                message={item.message}
                timeZone={timeZone}
              />
            ) : (
              <ChangeItem
                key={item.change.id}
                change={item.change}
                timeZone={timeZone}
              />
            ),
          )}
        </ul>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            reply.mutate({ questionId, body });
          }}
        >
          <textarea
            required
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={
              own
                ? "Answer, or say what you fixed"
                : `Write to ${nameOf(question.personId)}`
            }
            aria-label="Answer"
            rows={3}
            maxLength={4000}
            className={cn(inputClasses, "resize-y py-2.5")}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={reply.isPending}
            className="self-end"
          >
            <Send /> Send
          </Button>
        </form>
      </section>
      {open ? (
        <EntryDialog
          entry={open}
          timeZone={timeZone}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </>
  );
}
