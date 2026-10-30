import type { StorageBoxDetailData } from "~/features/storage-boxes/storage-box-types";
import { CopyButton } from "~/ui/CopyButton";
import { GlassPanel } from "~/ui/GlassPanel";

// Ready-made commands for the access methods that are on. Port 23 is the Storage Box SSH port.
export function ConnectionDetails({ box }: { box: StorageBoxDetailData }) {
  const host = box.server ?? `${box.username ?? "user"}.your-storagebox.de`;
  const user = box.username ?? "user";
  const examples = [
    { label: "Host", value: host, show: true },
    { label: "User", value: user, show: true },
    {
      label: "SFTP",
      value: `sftp -P 23 ${user}@${host}`,
      show: box.access.ssh,
    },
    {
      label: "rsync",
      value: `rsync -az -e 'ssh -p 23' ./backup/ ${user}@${host}:backup/`,
      show: box.access.ssh,
    },
    {
      label: "Samba",
      value: `//${host}/backup`,
      show: box.access.samba,
    },
    { label: "WebDAV", value: `https://${host}`, show: box.access.webdav },
  ].filter((entry) => entry.show);

  return (
    <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
      <h2 className="font-display text-lg font-medium tracking-tight">
        Connect
      </h2>
      <dl className="flex flex-col gap-2">
        {examples.map((entry) => (
          <div
            key={entry.label}
            className="bg-raised/50 rounded-control grid grid-cols-[5rem_1fr_auto] items-center gap-3 px-3 py-2"
          >
            <dt className="text-fg-muted text-sm">{entry.label}</dt>
            <dd className="font-mono text-sm break-all">{entry.value}</dd>
            <CopyButton value={entry.value} label={entry.label} />
          </div>
        ))}
      </dl>
      {!box.access.reachableExternally ? (
        <p className="text-fg-muted text-sm">
          Only servers in the cloud can connect. Turn on "Reachable from outside
          the cloud" for other machines.
        </p>
      ) : null}
    </GlassPanel>
  );
}
