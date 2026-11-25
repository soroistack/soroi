import { diskUsage } from "~/features/servers/disk-usage";
import { formatMemoryGb } from "~/features/servers/format-metrics";

interface AgentLoad {
  cpuPercent: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number | null;
  diskUsedBytes?: number | null;
  diskTotalBytes?: number | null;
  diskFreeBytes?: number | null;
}

// The Servers list's usage line, from the app server agent's last report.
// Null for a server without the agent, before its first report, or while it is not running.
export function serverLoad(
  agent: AgentLoad | null | undefined,
  status: string,
) {
  if (!agent || status !== "running" || agent.cpuPercent === null) return null;
  const memory =
    agent.memoryUsedBytes !== null &&
    agent.memoryTotalBytes !== null &&
    agent.memoryTotalBytes > 0
      ? `${formatMemoryGb(agent.memoryUsedBytes)} / ${formatMemoryGb(agent.memoryTotalBytes)} GB`
      : null;
  return {
    cpu: `${Math.round(agent.cpuPercent)}%`,
    memory,
    disk: diskUsage(agent),
  };
}
