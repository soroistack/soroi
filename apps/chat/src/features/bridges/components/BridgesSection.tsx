import { useQuery } from "@tanstack/react-query";
import { BridgeItem } from "~/features/bridges/components/BridgeItem";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function BridgesSection({ channelId }: { channelId: string }) {
  const trpc = useTRPC();
  const session = useSession();
  const setup = useQuery(
    trpc.bridges.setup.queryOptions(
      { channelId },
      // Slack connects in another tab.
      { enabled: session.isAdmin, refetchOnWindowFocus: "always" },
    ),
  );
  if (!session.isAdmin) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Telegram, Discord and Slack</h3>
        <p className="text-fg-muted text-caption">
          Link a group or channel there. New messages go both ways, so people
          outside your workspace read what is written here.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {setup.data?.map((item) => (
          <BridgeItem key={item.service} channelId={channelId} item={item} />
        ))}
      </ul>
    </section>
  );
}
