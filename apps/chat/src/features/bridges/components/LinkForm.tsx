import type { BridgeSetup } from "~/features/bridges/server/service";
import { OutsideChannelForm } from "~/features/bridges/components/OutsideChannelForm";
import { OutsideLink } from "~/features/bridges/components/OutsideLink";
import { TelegramGroupForm } from "~/features/bridges/components/TelegramGroupForm";

export function LinkForm({
  channelId,
  item: { service, bot },
}: {
  channelId: string;
  item: BridgeSetup;
}) {
  if (service === "telegram")
    return <TelegramGroupForm channelId={channelId} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg-muted text-caption">
        {bot?.inviteUrl ? (
          <>
            <OutsideLink href={bot.inviteUrl}>
              Invite the bot to your Discord server
            </OutsideLink>{" "}
            first. Then its channels show here.
          </>
        ) : (
          "The app joins a public channel by itself. For a private channel, type /invite @Soroi Chat there first."
        )}
      </p>
      <OutsideChannelForm channelId={channelId} service={service} />
    </div>
  );
}
