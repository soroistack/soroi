import type { NetworkDetailData } from "~/features/networks/network-types";
import { motion, useReducedMotion } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { duration, ease, staggerDelay } from "~/ui/motion-presets";

const COLUMN = { network: 70, subnet: 300, server: 540 } as const;
const ROW = 56;
const PAD = 36;
const WIDTH = 680;

interface NetworkTopologyProps {
  network: Pick<NetworkDetailData, "name" | "ipRange" | "subnets" | "servers">;
}

function link(from: { x: number; y: number }, to: { x: number; y: number }) {
  const mid = (from.x + to.x) / 2;
  return `M ${from.x} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${to.x} ${to.y}`;
}

// Network on the left, its subnets in the middle, attached servers on the right.
// Links draw in once, then a slow dashed flow runs along them unless reduced motion is on.
export function NetworkTopology({ network }: NetworkTopologyProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const servers = network.subnets.flatMap((subnet, subnetIndex) =>
    network.servers
      .filter((server) => subnet.serverIds.includes(server.id))
      .map((server) => ({ ...server, subnetIndex })),
  );
  const rows = Math.max(network.subnets.length, servers.length, 1);
  const height = rows * ROW + PAD * 2;
  const rowY = (index: number, count: number) =>
    PAD + ((index + 0.5) * (rows * ROW)) / Math.max(count, 1);
  const root = { x: COLUMN.network, y: height / 2 };
  const subnetPoints = network.subnets.map((_, index) => ({
    x: COLUMN.subnet,
    y: rowY(index, network.subnets.length),
  }));
  const serverPoints = servers.map((_, index) => ({
    x: COLUMN.server,
    y: rowY(index, servers.length),
  }));
  const links = [
    ...subnetPoints.map((point) =>
      link({ x: root.x + 14, y: root.y }, { x: point.x - 10, y: point.y }),
    ),
    ...servers.flatMap((server, index) => {
      const from = subnetPoints[server.subnetIndex];
      const to = serverPoints[index];
      return from && to
        ? [link({ x: from.x + 10, y: from.y }, { x: to.x - 8, y: to.y })]
        : [];
    }),
  ];

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height}`}
      role="img"
      aria-label={t("networks.networkTopology.aria", {
        name: network.name,
        subnets: network.subnets.length,
        servers: network.servers.length,
      })}
      className="h-auto w-full"
    >
      {links.map((path, index) => (
        <g key={path}>
          <motion.path
            d={path}
            fill="none"
            className="stroke-line-strong"
            strokeWidth={1.5}
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{
              duration: duration.slow,
              ease: ease.out,
              delay: staggerDelay(index),
            }}
          />
          {reduced ? null : (
            <motion.path
              d={path}
              fill="none"
              className="stroke-ion/60"
              strokeWidth={1.5}
              strokeDasharray="2 14"
              strokeLinecap="round"
              initial={{ strokeDashoffset: 0 }}
              animate={{ strokeDashoffset: -64 }}
              transition={{ duration: 2.4, ease: "linear", repeat: Infinity }}
            />
          )}
        </g>
      ))}

      <motion.g
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: duration.slow, ease: ease.out }}
      >
        <circle
          cx={root.x}
          cy={root.y}
          r={14}
          className="fill-ion/15 stroke-ion"
          strokeWidth={1.5}
        />
        <circle cx={root.x} cy={root.y} r={4} className="fill-ion" />
        <text
          x={root.x}
          y={root.y + 32}
          textAnchor="middle"
          className="fill-fg text-[13px]"
        >
          {network.name}
        </text>
        <text
          x={root.x}
          y={root.y + 48}
          textAnchor="middle"
          className="fill-fg-subtle font-mono text-[11px] tabular-nums"
        >
          {network.ipRange}
        </text>
      </motion.g>

      {network.subnets.map((subnet, index) => {
        const point = subnetPoints[index];
        if (!point) return null;
        return (
          <motion.g
            key={subnet.ipRange ?? index}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{
              duration: duration.base,
              ease: ease.out,
              delay: staggerDelay(index + 1),
            }}
          >
            <rect
              x={point.x - 10}
              y={point.y - 10}
              width={20}
              height={20}
              rx={5}
              className="fill-raised stroke-line-strong"
              strokeWidth={1.5}
            />
            <text
              x={point.x + 18}
              y={point.y - 2}
              className="fill-fg font-mono text-[12px] tabular-nums"
            >
              {subnet.ipRange}
            </text>
            <text
              x={point.x + 18}
              y={point.y + 13}
              className="fill-fg-subtle text-[11px]"
            >
              {subnet.networkZone}
            </text>
          </motion.g>
        );
      })}

      {servers.map((server, index) => {
        const point = serverPoints[index];
        if (!point) return null;
        const running = server.status === "running";
        return (
          <motion.g
            key={server.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{
              duration: duration.base,
              ease: ease.out,
              delay: staggerDelay(index + 2),
            }}
          >
            <circle
              cx={point.x}
              cy={point.y}
              r={7}
              className={
                running ? "fill-ion stroke-ion" : "fill-canvas stroke-fg-subtle"
              }
              strokeWidth={1.5}
            />
            <text
              x={point.x + 14}
              y={point.y - 2}
              className="fill-fg text-[12px]"
            >
              {server.name}
            </text>
            <text
              x={point.x + 14}
              y={point.y + 13}
              className="fill-fg-subtle font-mono text-[11px] tabular-nums"
            >
              {server.privateIp}
            </text>
          </motion.g>
        );
      })}

      {servers.length === 0 ? (
        <text
          x={COLUMN.server}
          y={height / 2 + 4}
          className="fill-fg-subtle text-[12px]"
        >
          {t("networks.networkTopology.noServersAttached")}
        </text>
      ) : null}
    </svg>
  );
}
