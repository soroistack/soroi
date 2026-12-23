import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useHydrated, useNavigate, useSearch } from "@tanstack/react-router";
import { ChannelIcon } from "~/features/channels/components/ChannelIcon";
import { ChannelItem } from "~/features/channels/components/ChannelItem";
import { PickAccountDialog } from "~/features/channels/components/PickAccountDialog";
import { SettingsSection } from "~/features/inbox/components/SettingsSection";
import { useTRPC } from "~/platform/trpc-client";

const CONNECTS = [
  { kind: "messenger", label: "Connect Facebook Page" },
  { kind: "instagram", label: "Connect Instagram" },
] as const;

const LOGIN_RESULTS = {
  off: "Meta is not set up on this server yet.",
  admins: "Only owners and admins of the workspace connect channels.",
  expired: "The Facebook login took too long. Connect again.",
  cancelled: "You closed the Facebook login. Nothing is connected.",
  failed: "Facebook did not finish the login. Connect again.",
};

export function ChannelsSection() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.channels.list.queryOptions());
  const search = useSearch({ from: "/_app/settings" });
  const navigate = useNavigate({ from: "/settings" });
  // The dialog draws into document.body, which the server does not have.
  const hydrated = useHydrated();
  return (
    <SettingsSection
      title="Channels"
      text="Messages to your Facebook Page and Instagram come to this inbox, and your answers go back to the same chat. Meta takes answers for 24 hours after the customer's last message."
    >
      {search.channels ? (
        <p
          role="status"
          className="bg-plasma/12 rounded-control px-3 py-2 text-sm"
        >
          {LOGIN_RESULTS[search.channels]}
        </p>
      ) : null}
      {data.channels.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {data.channels.map((item) => (
            <ChannelItem
              key={item.id}
              item={item}
              canConnect={data.canConnect}
            />
          ))}
        </ul>
      ) : null}
      {!data.ready ? (
        <p className="text-fg-muted bg-raised/60 rounded-control px-3 py-2 text-sm">
          Messenger and Instagram are not set up on this server yet.
        </p>
      ) : data.canConnect ? (
        <div className="flex flex-wrap gap-2">
          {CONNECTS.map((item) => (
            <a
              key={item.kind}
              href={`/api/meta/connect?channel=${item.kind}`}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              <ChannelIcon channel={item.kind} />
              {item.label}
            </a>
          ))}
        </div>
      ) : (
        <p className="text-fg-muted text-sm">
          Ask an owner or admin of the workspace to connect a channel.
        </p>
      )}
      {hydrated && search.connect && data.canConnect ? (
        <PickAccountDialog
          kind={search.connect}
          onClose={() => navigate({ search: {}, replace: true })}
        />
      ) : null}
    </SettingsSection>
  );
}
