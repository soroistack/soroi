import type { ChatItem, ChatStreamEvent } from "~/features/assistant/assistant";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  applyChatEvent,
  ASSISTANT_CHAT_PATH,
} from "~/features/assistant/assistant";
import { useTRPC } from "~/platform/trpc-client";
import { WORKSPACE_HEADER } from "~/platform/workspace-request";

// Reads the NDJSON chat stream line by line.
async function* readEvents(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim()) yield JSON.parse(line) as ChatStreamEvent;
    }
  }
}

function notice(items: ChatItem[], message: string): ChatItem[] {
  return applyChatEvent(items, { type: "error", message });
}

export function useAssistantChat() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const { data: me } = useQuery(trpc.workspaces.me.queryOptions());
  const workspaceId = me?.current.id;

  async function refreshLists() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.assistant.conversations.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.assistant.status.queryKey(),
      }),
    ]);
  }

  async function send(message: string) {
    const text = message.trim();
    if (!text || streaming) return;
    setItems((previous) => [
      ...previous,
      { kind: "user", id: `local-${previous.length}`, text },
    ]);
    setStreaming(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const response = await fetch(ASSISTANT_CHAT_PATH, {
        method: "POST",
        // The same workspace the page shows. Without it the server uses the default workspace.
        headers: {
          "content-type": "application/json",
          ...(workspaceId ? { [WORKSPACE_HEADER]: workspaceId } : {}),
        },
        body: JSON.stringify({ conversationId, message: text }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setItems((previous) =>
          notice(previous, body?.error ?? "The assistant could not answer."),
        );
        return;
      }
      for await (const event of readEvents(response.body)) {
        if (event.type === "conversation") {
          setConversationId(event.conversationId);
          setTitle(event.title);
        }
        if (event.type === "usage") {
          queryClient.setQueryData(trpc.assistant.status.queryKey(), (old) =>
            old ? { ...old, spentCents: event.spentCents } : old,
          );
        }
        setItems((previous) => applyChatEvent(previous, event));
      }
    } catch {
      setItems((previous) =>
        notice(
          previous,
          controller.signal.aborted
            ? "Stopped."
            : "The connection dropped. Try again.",
        ),
      );
    } finally {
      abort.current = null;
      setStreaming(false);
      await refreshLists();
    }
  }

  function stop() {
    abort.current?.abort();
  }

  async function open(id: string) {
    if (streaming) return;
    setLoading(true);
    try {
      const conversation = await queryClient.fetchQuery(
        trpc.assistant.conversation.queryOptions({ conversationId: id }),
      );
      setConversationId(conversation.id);
      setTitle(conversation.title);
      setItems(conversation.items);
    } catch {
      setItems((previous) =>
        notice(previous, "That conversation could not be loaded."),
      );
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    if (streaming) return;
    setConversationId(null);
    setTitle(null);
    setItems([]);
  }

  return {
    conversationId,
    title,
    items,
    streaming,
    loading,
    send,
    stop,
    open,
    reset,
  };
}

export type AssistantChat = ReturnType<typeof useAssistantChat>;
