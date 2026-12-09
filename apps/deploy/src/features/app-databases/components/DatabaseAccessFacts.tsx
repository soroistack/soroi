import type { AppDatabaseView } from "~/features/app-databases/server/service";
import { DATABASE_STATUS_VIEW } from "~/features/app-databases/app-database-status";
import { useT } from "~/features/i18n/use-t";
import { StatusDot } from "~/ui/StatusDot";

type Access = Pick<
  AppDatabaseView["sharing"]["usedBy"][number],
  "role" | "envKey" | "allowCreate" | "status" | "statusMessage"
>;

export function DatabaseAccessFacts({ access }: { access: Access }) {
  const t = useT();
  const view = DATABASE_STATUS_VIEW[access.status];
  return (
    <span className="text-fg-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <StatusDot status={view.dot} label={view.label} showLabel />
      <span>
        {t("appDatabases.databaseAccessFacts.role")}
        <code className="text-fg font-mono">{access.role}</code>
      </span>
      <span>
        {t("appDatabases.databaseAccessFacts.env")}
        <code className="text-fg font-mono">{access.envKey}</code>
      </span>
      <span>{access.allowCreate ? "CONNECT and CREATE" : "CONNECT"}</span>
      {access.statusMessage ? (
        <span className="text-danger">{access.statusMessage}</span>
      ) : null}
    </span>
  );
}
