import type { ChannelData } from "~/features/channels/components/use-channel";
import { useState } from "react";
import { Avatar } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Hash, Settings2 } from "lucide-react";
import { LinkedPlaces } from "~/features/bridges/components/LinkedPlaces";
import { CallButton } from "~/features/calls/components/CallButton";
import { meetRuns } from "~/features/calls/meet-runs";
import { ChannelSettingsDialog } from "~/features/channels/components/ChannelSettingsDialog";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";

export function ChannelHeader({ channel }: { channel: ChannelData }) {
  const session = useSession();
  const { memberOf, nameOf } = useMembers();
  const [settings, setSettings] = useState(false);
  const person = memberOf(channel.people[0] ?? "");
  const canCall =
    meetRuns &&
    channel.joined &&
    !channel.archivedAt &&
    channel.people[0] !== session.user.id;
  return (
    <div className="flex h-14 shrink-0 items-center gap-2 px-4">
      <Link
        to="/channels"
        aria-label="All channels"
        className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg -ml-2 grid size-9 place-items-center md:hidden"
      >
        <ArrowLeft className="size-4" />
      </Link>
      {channel.kind === "direct" ? (
        <Avatar
          name={person?.name ?? null}
          email={person?.email ?? null}
          color={person?.color}
        />
      ) : (
        <Hash className="text-fg-subtle size-5 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 items-baseline gap-3">
        <h1 className="font-display truncate text-base font-medium tracking-tight">
          {channel.kind === "direct"
            ? channel.people.map(nameOf).join(", ")
            : channel.name}
        </h1>
        {channel.topic ? (
          <p className="text-fg-muted hidden min-w-0 truncate text-sm sm:block">
            {channel.topic}
          </p>
        ) : null}
      </div>
      <LinkedPlaces channelId={channel.id} />
      {canCall ? <CallButton channelId={channel.id} /> : null}
      {channel.kind === "channel" ? (
        <button
          type="button"
          onClick={() => setSettings(true)}
          aria-label="Channel settings"
          title="Channel settings"
          className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-9 shrink-0 cursor-pointer place-items-center"
        >
          <Settings2 className="size-4" />
        </button>
      ) : null}
      {settings ? (
        <ChannelSettingsDialog
          channel={channel}
          onClose={() => setSettings(false)}
        />
      ) : null}
    </div>
  );
}
