import type { ServerListRow } from "~/features/servers/server-outputs";
import { motion } from "motion/react";
import { formatCents } from "~/features/billing/format-money";
import { listContainer, listItem } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

export function ServerSummaryStrip({ servers }: { servers: ServerListRow[] }) {
  const running = servers.filter(
    (server) => server.status === "running",
  ).length;
  const cores = servers.reduce(
    (sum, server) => sum + server.serverType.cores,
    0,
  );
  const runRate = servers.reduce(
    (sum, server) => sum + (server.monthlyCents ?? 0),
    0,
  );
  const stats = [
    { label: "Servers", value: servers.length, format: undefined },
    { label: "Running", value: running, format: undefined },
    { label: "vCPU", value: cores, format: undefined },
    {
      label: "Monthly run-rate",
      value: runRate,
      format: (value: number) => formatCents(Math.round(value)),
    },
  ];

  return (
    <motion.dl
      variants={listContainer}
      initial="hidden"
      animate="visible"
      className="glass rounded-panel divide-line grid grid-cols-2 divide-x divide-y sm:grid-cols-4 sm:divide-y-0"
    >
      {stats.map((stat) => (
        <motion.div
          key={stat.label}
          variants={listItem}
          className="flex flex-col gap-1 px-5 py-4"
        >
          <dt className="text-fg-subtle text-xs">{stat.label}</dt>
          <dd className="text-fg text-xl">
            <NumberTicker value={stat.value} format={stat.format} />
          </dd>
        </motion.div>
      ))}
    </motion.dl>
  );
}
