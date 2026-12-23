import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Link,
  useHydrated,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";
import { ChannelIcon } from "~/features/channels/components/ChannelIcon";
import { ChannelItem } from "~/features/channels/components/ChannelItem";
import { ConnectWhatsAppDialog } from "~/features/channels/components/ConnectWhatsAppDialog";
import { PickAccountDialog } from "~/features/channels/components/PickAccountDialog";
import { SettingsSection } from "~/features/inbox/components/SettingsSection";
import { useTRPC } from "~/platform/trpc-client";

const CONNECTS = [
  { kind: "messenger", label: "Connect Facebook Page" },
  { kind: "instagram", label: "Connect Instagram" },
] as const;

const connectClasses = buttonVariants({ variant: "secondary", size: "sm" });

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
  const close = () =>
    navigate({ search: {}, replace: true, resetScroll: false });
  return (
    <SettingsSection
      title="Channels"
      text="Messages to your Facebook Page, Instagram and WhatsApp come to this inbox, and your answers go back to the same chat. Meta takes answers for 24 hours after the customer's last message."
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
      {!data.pagesReady && !data.whatsApp ? (
        <p className="text-fg-muted bg-raised/60 rounded-control px-3 py-2 text-sm">
          Channels are not set up on this server yet.
        </p>
      ) : data.canConnect ? (
        <div className="flex flex-wrap gap-2">
          {data.pagesReady
            ? CONNECTS.map((item) => (
                <a
                  key={item.kind}
                  href={`/api/meta/connect?channel=${item.kind}`}
                  className={connectClasses}
                >
                  <ChannelIcon channel={item.kind} />
                  {item.label}
                </a>
              ))
            : null}
          {data.whatsApp ? (
            <Link
              to="/settings"
              search={{ connect: "whatsapp" }}
              resetScroll={false}
              className={connectClasses}
            >
              <ChannelIcon channel="whatsapp" />
              Connect WhatsApp
            </Link>
          ) : null}
        </div>
      ) : (
        <p className="text-fg-muted text-sm">
          Ask an owner or admin of the workspace to connect a channel.
        </p>
      )}
      {hydrated && search.connect && data.canConnect ? (
        search.connect !== "whatsapp" ? (
          <PickAccountDialog kind={search.connect} onClose={close} />
        ) : data.whatsApp ? (
          <ConnectWhatsAppDialog setup={data.whatsApp} onClose={close} />
        ) : null
      ) : null}
    </SettingsSection>
  );
}
