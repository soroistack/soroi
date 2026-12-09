import type {
  AppDomainStatus,
  AppStatus,
  DeploymentStatus,
  DeploymentTrigger,
  GitProvider,
} from "~/features/apps/apps";
import type { MessageKey } from "~/features/i18n/messages";
import type { Translate } from "~/features/i18n/translator";
import type { ResourceStatus, StatusTone } from "~/ui/resource-status";
import { formatBytes } from "~/features/servers/format-metrics";

export const APP_STATUS_VIEW: Record<
  AppStatus,
  { dot: ResourceStatus; labelKey: MessageKey }
> = {
  new: { dot: "off", labelKey: "apps.status.notDeployedYet" },
  deploying: { dot: "starting", labelKey: "apps.status.deploying" },
  live: { dot: "running", labelKey: "apps.status.live" },
  failed: { dot: "error", labelKey: "apps.status.deployFailed" },
  stopped: { dot: "off", labelKey: "apps.status.stopped" },
};

export const DEPLOYMENT_STATUS_VIEW: Record<
  DeploymentStatus,
  { tone: StatusTone; labelKey: MessageKey }
> = {
  queued: { tone: "neutral", labelKey: "apps.status.queued" },
  building: { tone: "flare", labelKey: "apps.status.building" },
  releasing: { tone: "flare", labelKey: "apps.status.releasing" },
  live: { tone: "ion", labelKey: "apps.status.live" },
  failed: { tone: "danger", labelKey: "apps.status.failed" },
  cancelled: { tone: "neutral", labelKey: "apps.status.cancelled" },
  superseded: { tone: "neutral", labelKey: "apps.status.replaced" },
};

export const TRIGGER_LABEL_KEYS: Record<DeploymentTrigger, MessageKey> = {
  push: "apps.trigger.push",
  manual: "apps.trigger.manualDeploy",
  ci: "apps.trigger.fromCi",
  rollback: "apps.trigger.rollback",
  restart: "apps.trigger.restartWithNewSettings",
  move: "apps.trigger.movedToAnotherServer",
  patch: "apps.trigger.securityPatch",
};

export const DOMAIN_STATUS_VIEW: Record<
  AppDomainStatus,
  { dot: ResourceStatus; labelKey: MessageKey }
> = {
  pending_dns: { dot: "starting", labelKey: "apps.status.waitingForDns" },
  active: { dot: "running", labelKey: "apps.status.active" },
  error: { dot: "error", labelKey: "apps.status.notReachable" },
};

export interface AppStateInput {
  status: AppStatus;
  lastDeployment: { status: DeploymentStatus } | null;
  domains: readonly { status: AppDomainStatus }[];
  live: { state: string } | null;
}

// A finished deploy does not mean visitors reach the app: DNS can point elsewhere or the app can crash.
export function isAppOffline(app: AppStateInput) {
  if (app.status !== "live") return false;
  if (
    app.live &&
    app.live.state !== "running" &&
    app.live.state !== "starting"
  ) {
    return true;
  }
  return (
    app.domains.length > 0 &&
    !app.domains.some((domain) => domain.status === "active")
  );
}

// The app's state in one word for lists and the Home cards, deploys first.
export function appStateView(app: AppStateInput): {
  dot: ResourceStatus;
  labelKey: MessageKey;
} {
  const last = app.lastDeployment?.status;
  if (last && isDeploymentActive(last)) {
    return { dot: "starting", labelKey: DEPLOYMENT_STATUS_VIEW[last].labelKey };
  }
  if (isAppOffline(app))
    return { dot: "error", labelKey: "apps.status.offline" };
  return APP_STATUS_VIEW[app.status];
}

export function isDeploymentActive(status: DeploymentStatus) {
  return status === "queued" || status === "building" || status === "releasing";
}

// An earlier deploy that ran and still has its image. The one that runs now is excluded.
export function canRollBackTo(
  deployment: { id: string; status: DeploymentStatus; image: string | null },
  currentDeploymentId: string | null,
) {
  return (
    deployment.id !== currentDeploymentId &&
    deployment.image !== null &&
    (deployment.status === "live" || deployment.status === "superseded")
  );
}

// "42 s", "3 min 5 s", "1 h 2 min".
export function formatDuration(ms: number | null) {
  if (ms === null || ms < 0) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rest = seconds % 60;
    return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function firstLine(message: string | null, max = 72) {
  const line = (message ?? "").split("\n")[0]?.trim() ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

const GIT_HOSTS: Record<GitProvider, string> = {
  github: "https://github.com",
  gitlab: "https://gitlab.com",
};

export function commitUrl(
  provider: GitProvider | null,
  repo: string | null,
  sha: string | null,
) {
  if (!provider || !repo || !sha) return null;
  return provider === "github"
    ? `${GIT_HOSTS.github}/${repo}/commit/${sha}`
    : `${GIT_HOSTS.gitlab}/${repo}/-/commit/${sha}`;
}

export function repoUrl(provider: GitProvider | null, repo: string | null) {
  if (!provider || !repo) return null;
  return `${GIT_HOSTS[provider]}/${repo}`;
}

// Active domains first. Pending ones still show, so the person sees where the app will be.
export function liveUrls(
  domains: readonly { domain: string; status: AppDomainStatus }[],
) {
  const order: Record<AppDomainStatus, number> = {
    active: 0,
    pending_dns: 1,
    error: 2,
  };
  return [...domains]
    .sort((a, b) => order[a.status] - order[b.status])
    .map((entry) => ({
      url: `https://${entry.domain}`,
      domain: entry.domain,
      active: entry.status === "active",
    }));
}

// Percentages for the CPU and memory bars. Docker counts CPU per core, so 100% is one core.
export function usageBars(
  live: {
    cpuPercent: number;
    memoryBytes: number;
    memoryLimitBytes: number;
  } | null,
) {
  if (!live) return null;
  return {
    cpuPercent: clampPercent(live.cpuPercent),
    memoryPercent:
      live.memoryLimitBytes > 0
        ? clampPercent((live.memoryBytes / live.memoryLimitBytes) * 100)
        : 0,
  };
}

// The app's share of the server disk. Null until the agent has measured it.
export function appDiskLine(
  t: Translate,
  live: { imageBytes?: number | null; dataBytes?: number | null } | null,
) {
  const image = live?.imageBytes ?? null;
  const data = live?.dataBytes ?? null;
  if (image === null && data === null) return null;
  const parts = [
    image === null
      ? null
      : t("apps.status.diskImage", { size: formatBytes(image) }),
    data === null
      ? null
      : t("apps.status.diskData", { size: formatBytes(data) }),
  ].filter((part) => part !== null);
  return t("apps.status.diskLine", {
    size: formatBytes((image ?? 0) + (data ?? 0)),
    parts: parts.join(", "),
  });
}

export function clampPercent(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

// "3 apps, 45% RAM free" for the server picker.
export function serverFitHint(
  t: Translate,
  input: { appCount: number; memoryPercent: number | null },
) {
  const apps =
    input.appCount === 0
      ? t("apps.status.noAppsYet")
      : t("counts.apps", { count: input.appCount });
  if (input.memoryPercent === null) return t("apps.status.fitNoData", { apps });
  const free = Math.round(100 - clampPercent(input.memoryPercent));
  return t("apps.status.fitFree", { apps, free });
}
