import { useT } from "~/features/i18n/use-t";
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
  const t = useT();
  const rows = [
    { label: t("appDatabases.settings.sshHost"), value: settings.sshHost },
    { label: t("appDatabases.settings.sshUser"), value: settings.sshUser },
    { label: t("appDatabases.settings.host"), value: settings.host },
    { label: t("appDatabases.settings.port"), value: String(settings.port) },
    { label: t("appDatabases.settings.database"), value: settings.database },
    { label: t("appDatabases.settings.user"), value: settings.user },
  ];

  return (
    <div className="flex flex-col gap-2">
      <span className="text-fg-muted text-sm">
        {t("appDatabases.databaseAppSettings.tableplusDbeaverOrDatagrip")}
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
          <dt className="text-fg-muted">
            {t("appDatabases.databaseAppSettings.password")}
          </dt>
          <dd className="text-fg-subtle">
            {t("appDatabases.databaseAppSettings.revealItOnceAbove")}
          </dd>
        </div>
      </dl>
    </div>
  );
}
