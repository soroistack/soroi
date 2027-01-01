import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { Link } from "@tanstack/react-router";
import { ChatRowBody } from "~/features/personal/components/ChatRowBody";

export type ChatSummary =
  inferRouterOutputs<AppRouter>["personal"]["channels"]["sidebar"]["directs"][number];

export function ChatRow({ chat }: { chat: ChatSummary }) {
  return (
    <Link
      to="/personal/$channelId"
      params={{ channelId: chat.id }}
      className="rounded-control flex items-center gap-3 px-2.5 py-2 transition-colors"
      activeProps={{ className: "bg-accent/15" }}
      inactiveProps={{ className: "hover:bg-raised/70" }}
    >
      <ChatRowBody chat={chat} />
    </Link>
  );
}
