import type {
  DatabaseSize,
  DatabaseStatus,
} from "~/features/databases/databases";
import type { MessageKey } from "~/features/i18n/messages";
import type { Translate } from "~/features/i18n/translator";
import type { ResourceStatus } from "~/ui/resource-status";
import { DATABASE_SIZES } from "~/features/databases/databases";

// Plain words for each database status. Degraded and failed both need the person to act.
const STATUS_VIEWS: Record<
  DatabaseStatus,
  { dot: ResourceStatus; labelKey: MessageKey }
> = {
  available: { dot: "running", labelKey: "databases.status.running" },
  provisioning: {
    dot: "starting",
    labelKey: "databases.status.startingUp",
  },
  restoring: {
    dot: "starting",
    labelKey: "databases.status.restoring",
  },
  degraded: {
    dot: "error",
    labelKey: "databases.status.needsAttention",
  },
  failed: {
    dot: "error",
    labelKey: "databases.status.needsAttention",
  },
  stopped: { dot: "off", labelKey: "databases.status.stopped" },
  deleting: { dot: "stopping", labelKey: "databases.status.deleting" },
  deleted: { dot: "off", labelKey: "databases.status.deleted" },
};

export function databaseStatusView(status: DatabaseStatus) {
  return STATUS_VIEWS[status];
}

export const SIZE_LABEL_KEYS: Record<DatabaseSize, MessageKey> = {
  small: "databases.sizes.small",
  medium: "databases.sizes.medium",
  large: "databases.sizes.large",
  xlarge: "databases.sizes.xlarge",
};

// The preset a server type belongs to, or null for a type picked by hand.
export function sizeOfServerType(serverType: string): DatabaseSize | null {
  const entry = Object.entries(DATABASE_SIZES).find(
    ([, size]) => size.serverType === serverType,
  );
  return entry ? (entry[0] as DatabaseSize) : null;
}

// "Postgres 17 · Small". Types outside the presets show their code.
export function databaseKindLabel(
  t: Translate,
  version: string,
  serverType: string,
) {
  const size = sizeOfServerType(serverType);
  return t("databases.kind", {
    version,
    size: size ? t(SIZE_LABEL_KEYS[size]) : serverType.toUpperCase(),
  });
}
