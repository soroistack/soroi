import { CopyButton } from "~/ui/CopyButton";

interface DatabaseAppSettingsProps {
  settings: {
    sshHost: string;
    sshUser: string;
    host: string;
    port: number;
    database: string;
    user: string;
  };
}

export function DatabaseAppSettings({ settings }: DatabaseAppSettingsProps) {
  const rows = [
    { label: "SSH host", value: settings.sshHost },
    { label: "SSH user", value: settings.sshUser },
    { label: "Host", value: settings.host },
    { label: "Port", value: String(settings.port) },
    { label: "Database", value: settings.database },
    { label: "User", value: settings.user },
  ];

  return (
    <div className="flex flex-col gap-2">
      <span className="text-fg-muted text-sm">
        TablePlus, DBeaver or DataGrip: turn on &ldquo;Over SSH&rdquo; and use
        your SSH key.
      </span>
      <dl className="border-line rounded-control divide-line flex flex-col divide-y border text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 px-3 py-2"
          >
            <dt className="text-fg-muted">{row.label}</dt>
            <dd className="flex min-w-0 items-center gap-2">
              <span className="text-fg truncate font-mono">{row.value}</span>
              <CopyButton value={row.value} label={row.label} />
            </dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <dt className="text-fg-muted">Password</dt>
          <dd className="text-fg-subtle">Reveal it once above</dd>
        </div>
      </dl>
    </div>
  );
}
