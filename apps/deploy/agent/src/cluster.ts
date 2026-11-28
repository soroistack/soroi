import type { AgentContext } from "./agent-context";

export function confDir(ctx: Pick<AgentContext, "config">) {
  return `/etc/postgresql/${ctx.config.pgVersion}/main`;
}

export function clusterUnit(ctx: Pick<AgentContext, "config">) {
  return `postgresql@${ctx.config.pgVersion}-main`;
}

export function binDir(ctx: Pick<AgentContext, "config">) {
  return `/usr/lib/postgresql/${ctx.config.pgVersion}/bin`;
}
