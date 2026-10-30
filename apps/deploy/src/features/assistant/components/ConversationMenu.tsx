import { Menu } from "@base-ui/react/menu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, MessageSquare, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";

interface ConversationMenuProps {
  currentId: string | null;
  title: string;
  disabled: boolean;
  onOpen: (id: string) => void;
  onDeleted: () => void;
}

export function ConversationMenu({
  currentId,
  title,
  disabled,
  onOpen,
  onDeleted,
}: ConversationMenuProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // client-query: the menu sits in the assistant panel, which is closed at load. Its button
  // and ⌘J prefetch the list.
  const { data: conversations = [] } = useQuery(
    trpc.assistant.conversations.queryOptions(),
  );
  const remove = useMutation(trpc.assistant.delete.mutationOptions());

  async function deleteCurrent() {
    if (!currentId) return;
    try {
      await remove.mutateAsync({ conversationId: currentId });
      onDeleted();
      toast.success("Conversation deleted.");
    } catch {
      toast.error("The conversation could not be deleted.");
    }
    await queryClient.invalidateQueries({
      queryKey: trpc.assistant.conversations.queryKey(),
    });
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={disabled}
        className="rounded-control text-fg hover:bg-raised/60 data-popup-open:bg-raised/60 flex h-9 min-w-0 cursor-pointer items-center gap-1.5 px-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="truncate">{title}</span>
        <ChevronsUpDown
          aria-hidden
          className="text-fg-subtle size-3.5 shrink-0"
        />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="start" className="z-50">
          <Menu.Popup
            className={cn(popupClasses, "max-h-80 w-72 overflow-y-auto")}
          >
            {conversations.length === 0 ? (
              <p className="text-fg-subtle px-2.5 py-2 text-xs">
                No earlier conversations.
              </p>
            ) : (
              conversations.map((conversation) => (
                <Menu.Item
                  key={conversation.id}
                  onClick={() => onOpen(conversation.id)}
                  className={popupItemClasses}
                >
                  {conversation.id === currentId ? (
                    <Check className="text-plasma" />
                  ) : (
                    <MessageSquare />
                  )}
                  <span className="flex-1 truncate">{conversation.title}</span>
                </Menu.Item>
              ))
            )}
            {currentId ? (
              <>
                <Menu.Separator className="bg-line mx-1 my-1 h-px" />
                <Menu.Item
                  onClick={() => void deleteCurrent()}
                  className={cn(
                    popupItemClasses,
                    "text-danger data-highlighted:bg-danger/12 data-highlighted:text-danger",
                  )}
                >
                  <Trash2 />
                  Delete this conversation
                </Menu.Item>
              </>
            ) : null}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
