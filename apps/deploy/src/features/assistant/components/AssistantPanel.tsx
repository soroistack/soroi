import { useEffect, useRef } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SquarePen, X } from "lucide-react";
import { prefetchAssistant } from "~/features/assistant/assistant-prefetch";
import {
  setAssistantOpen,
  takePendingPrompt,
  toggleAssistant,
  useAssistantPanel,
} from "~/features/assistant/assistant-store";
import { AssistantComposer } from "~/features/assistant/components/AssistantComposer";
import { AssistantEmptyState } from "~/features/assistant/components/AssistantEmptyState";
import { AssistantMessageList } from "~/features/assistant/components/AssistantMessageList";
import { AssistantNotConfigured } from "~/features/assistant/components/AssistantNotConfigured";
import { BudgetMeter } from "~/features/assistant/components/BudgetMeter";
import { ConversationMenu } from "~/features/assistant/components/ConversationMenu";
import { useAssistantChat } from "~/features/assistant/use-assistant-chat";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { IconButton } from "~/ui/IconButton";
import { Spinner } from "~/ui/Spinner";

export function AssistantPanel() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { open, pendingPrompt } = useAssistantPanel();
  const chat = useAssistantChat();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // client-query: the panel is closed at load. Its button and ⌘J prefetch the status.
  const { data: status } = useQuery({
    ...trpc.assistant.status.queryOptions(),
    enabled: open,
  });
  const configured = status?.configured ?? false;
  const { send } = chat;

  // effect: ⌘J works on every page, so it listens on window. No React event covers that.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "j" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        prefetchAssistant(queryClient, trpc);
        toggleAssistant();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [queryClient, trpc]);

  // effect: a question from ⌘K waits in a store outside React. It goes out once the panel is
  // open, the status says the assistant can answer and no reply streams. These settle at
  // different times, so no single event handler sees all three.
  useEffect(() => {
    if (!open || !configured || chat.streaming || pendingPrompt === null)
      return;
    const prompt = takePendingPrompt();
    if (prompt) void send(prompt);
  }, [open, configured, chat.streaming, pendingPrompt, send]);

  const title = chat.title ?? "New conversation";

  return (
    <Dialog.Root
      open={open}
      onOpenChange={setAssistantOpen}
      modal={false}
      disablePointerDismissal
    >
      <Dialog.Portal>
        <Dialog.Popup
          initialFocus={inputRef}
          className="glass border-line max-sm:bg-surface-solid fixed inset-0 z-50 flex flex-col overflow-hidden transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none data-ending-style:translate-x-full data-ending-style:opacity-0 data-ending-style:duration-200 data-ending-style:ease-[cubic-bezier(0.7,0,0.84,0)] data-starting-style:translate-x-full data-starting-style:opacity-0 sm:top-14 sm:left-auto sm:z-30 sm:w-[440px] sm:rounded-none sm:border-y-0 sm:border-r-0 sm:border-l"
        >
          <header className="border-line flex h-14 shrink-0 items-center gap-1 border-b px-3">
            <span
              aria-hidden
              className={cn(
                "bg-plasma mx-1.5 size-2 rounded-full",
                chat.streaming && "status-breathe",
              )}
            />
            <Dialog.Title className="sr-only">Orbit assistant</Dialog.Title>
            <ConversationMenu
              currentId={chat.conversationId}
              title={title}
              disabled={chat.streaming || !configured}
              onOpen={(id) => void chat.open(id)}
              onDeleted={chat.reset}
            />
            <div className="ml-auto flex items-center gap-0.5">
              <IconButton
                size="sm"
                label="New conversation"
                icon={<SquarePen />}
                disabled={chat.streaming || chat.items.length === 0}
                onClick={() => {
                  chat.reset();
                  inputRef.current?.focus();
                }}
              />
              <Dialog.Close
                render={
                  <IconButton size="sm" label="Close assistant" icon={<X />} />
                }
              />
            </div>
          </header>
          {status && configured ? (
            <div className="border-line border-b px-5 py-2.5">
              <BudgetMeter
                spentCents={status.spentCents}
                budgetCents={status.budgetCents}
              />
            </div>
          ) : null}
          {!status ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          ) : !configured ? (
            <AssistantNotConfigured />
          ) : chat.loading ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          ) : chat.items.length === 0 ? (
            <AssistantEmptyState onPick={(prompt) => void send(prompt)} />
          ) : (
            <AssistantMessageList
              items={chat.items}
              streaming={chat.streaming}
            />
          )}
          <AssistantComposer
            disabled={!configured}
            streaming={chat.streaming}
            inputRef={inputRef}
            onSend={(message) => void send(message)}
            onStop={chat.stop}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
