import type { ComposeMode } from "~/features/compose/server/quote";
import type {
  MessageView,
  ThreadView,
} from "~/features/threads/server/service";
import { useEffect, useRef, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ComposeForm } from "~/features/compose/components/ComposeForm";
import { useCreateDraft } from "~/features/compose/components/use-create-draft";
import { focusOnOpen } from "~/features/shell/look";
import { HintBar } from "~/features/shortcuts/components/HintBar";
import { useKeys } from "~/features/shortcuts/use-keys";
import { ConversationBar } from "~/features/threads/components/ConversationBar";
import { MessageItem } from "~/features/threads/components/MessageItem";
import { ReplyBar } from "~/features/threads/components/ReplyBar";
import { ThreadActions } from "~/features/threads/components/ThreadActions";
import { useChangeThreads } from "~/features/threads/components/use-change-threads";
import { useThreads } from "~/features/threads/components/use-threads";
import { useTRPC } from "~/platform/trpc-client";

const elementOf = (id: string) => document.getElementById(`message-${id}`);

export function Conversation({
  thread,
  messages,
}: {
  thread: ThreadView;
  messages: MessageView[];
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { box, search, threads, setCursor } = useThreads();
  const { data: drafts } = useSuspenseQuery(
    trpc.drafts.list.queryOptions({ box }),
  );
  const { markRead, change } = useChangeThreads();
  const create = useCreateDraft();
  const last = messages.at(-1)!;
  const [currentId, setCurrentId] = useState(last.id);
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [images, setImages] = useState<ReadonlySet<string>>(new Set());
  // The answer the person just started takes the focus. One that waited, for example from an agent, does not.
  const [writing, setWriting] = useState<string | null>(null);
  const seenUnread = useRef(new Set<string>());
  for (const item of messages) if (item.unread) seenUnread.current.add(item.id);

  const current = messages.find((item) => item.id === currentId) ?? last;
  const isOpen = (item: MessageView) =>
    folds[item.id] ?? (item === last || seenUnread.current.has(item.id));
  const ids = new Set(messages.map((item) => item.id));
  const answers = drafts.filter(
    (item) => item.replyToId && ids.has(item.replyToId),
  );

  const at = threads.findIndex((item) => item.id === thread.id);
  const neighbour = (step: 1 | -1) => (at < 0 ? undefined : threads[at + step]);
  const params = { box: String(box) };
  const toList = () => void navigate({ to: "/mail/$box", params, search });
  const show = (next: ThreadView | undefined) => {
    if (!next) return toList();
    setCursor(next.id);
    void navigate({
      to: "/mail/$box/$threadId",
      params: { ...params, threadId: next.id },
      search,
      replace: true,
    });
  };
  /** After the open mail is done: the next one in that direction, else the other way, else the list. */
  const goOn = (step: 1 | -1) =>
    show(neighbour(step) ?? neighbour(step === 1 ? -1 : 1));

  const toMessage = (step: 1 | -1) => {
    const next = messages[messages.indexOf(current) + step];
    if (!next) return;
    setCurrentId(next.id);
    setFolds({ ...folds, [next.id]: true });
    elementOf(next.id)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const answer = (mode: ComposeMode) => {
    const field = document.querySelector<HTMLElement>("[data-answer] textarea");
    if (field && mode !== "forward") return field.focus();
    create.start({ mode, messageId: current.id }, setWriting);
  };
  const showImages = (id: string) => setImages(new Set([...images, id]));

  useKeys({
    back: toList,
    next: () => neighbour(1) && show(neighbour(1)),
    previous: () => neighbour(-1) && show(neighbour(-1)),
    nextMessage: () => toMessage(1),
    previousMessage: () => toMessage(-1),
    expand: () => setFolds({ ...folds, [current.id]: !isOpen(current) }),
    expandAll: () => {
      const open = !messages.every(isOpen);
      setFolds(Object.fromEntries(messages.map((item) => [item.id, open])));
    },
    reply: () => answer("reply"),
    replyAll: () => answer("replyAll"),
    forward: () => answer("forward"),
    images: current.hasHtml ? () => showImages(current.id) : undefined,
    download:
      current.files.length > 0
        ? () =>
            elementOf(current.id)
              ?.querySelectorAll<HTMLAnchorElement>("a[download]")
              .forEach((link) => link.click())
        : undefined,
  });

  // An open thread is read, also when an answer comes in while it is open. Once per message count, so
  // Mark as unread stays and a failed call does not repeat.
  const readFor = useRef(0);
  useEffect(() => {
    if (thread.unread === 0 || readFor.current === messages.length) return;
    readFor.current = messages.length;
    markRead(box, thread);
  }, [box, thread, messages.length, markRead]);

  return (
    <>
      <ConversationBar
        place={at < 0 ? null : { at: at + 1, of: threads.length }}
        onBack={toList}
        onPrevious={neighbour(-1) && (() => show(neighbour(-1)))}
        onNext={neighbour(1) && (() => show(neighbour(1)))}
      >
        <ThreadActions
          threads={[thread]}
          onMoved={(place, step) => (place === "inbox" ? null : goOn(step))}
          onUnread={toList}
        />
      </ConversationBar>
      <div
        data-page
        ref={focusOnOpen}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto outline-none"
      >
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-1 px-1 pb-12 sm:px-6">
          <h1 className="px-3 pt-4 pb-3 text-2xl font-semibold wrap-break-word sm:px-4">
            {thread.subject || "No subject"}
          </h1>
          {messages.map((item) => (
            <MessageItem
              key={item.id}
              item={item}
              open={isOpen(item)}
              current={messages.length > 1 && item === current}
              images={images.has(item.id)}
              onShowImages={() => showImages(item.id)}
              onToggle={() => {
                setCurrentId(item.id);
                setFolds({ ...folds, [item.id]: !isOpen(item) });
              }}
            />
          ))}
          {answers.map((draft) => (
            <ComposeForm
              key={draft.id}
              draft={draft}
              inThread
              autoFocus={draft.id === writing}
              onSentAndDone={() => {
                if (thread.place === "inbox") {
                  goOn(1);
                  change(box, [thread], { place: "archive" });
                } else toList();
              }}
            />
          ))}
          {answers.length === 0 ? (
            <ReplyBar
              all={last.head.to.length + last.head.cc.length > 1}
              pending={create.isPending}
              onAnswer={answer}
            />
          ) : null}
        </div>
      </div>
      <HintBar
        ids={[
          "next",
          "previous",
          "archive",
          "reply",
          "back",
          "palette",
          "help",
        ]}
      />
    </>
  );
}
