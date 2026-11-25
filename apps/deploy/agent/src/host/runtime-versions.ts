import type { RuntimeFact } from "~/features/apps/host-protocol";
import { runtimeFactSchema } from "~/features/apps/host-protocol";

import type { HostContext } from "./host-context";

// Official images set these, e.g. node:22 sets NODE_VERSION=22.12.0. A multi-stage build keeps
// only the last stage's env, which is the runtime that serves traffic.
const VERSION_ENV: Record<string, string> = {
  NODE_VERSION: "node",
  PHP_VERSION: "php",
  NGINX_VERSION: "nginx",
  PYTHON_VERSION: "python",
  RUBY_VERSION: "ruby",
  GOLANG_VERSION: "go",
  CADDY_VERSION: "caddy",
  BUN_VERSION: "bun",
  DENO_VERSION: "deno",
};

const MAX_RUNTIMES = 20;

function fact(
  tool: string,
  version: string,
  source: string | null,
  requested: string | null,
) {
  const parsed = runtimeFactSchema.safeParse({
    tool,
    version: version.trim().replace(/^v/, ""),
    source: source?.slice(0, 200) ?? null,
    requested: requested?.slice(0, 100) ?? null,
  });
  return parsed.success ? parsed.data : null;
}

export function runtimesFromEnv(env: readonly string[]): RuntimeFact[] {
  const found: RuntimeFact[] = [];
  for (const entry of env) {
    const at = entry.indexOf("=");
    const tool = VERSION_ENV[entry.slice(0, at)];
    if (at < 0 || !tool) continue;
    const row = fact(
      tool,
      entry.slice(at + 1),
      `image env ${entry.slice(0, at)}`,
      null,
    );
    if (row) found.push(row);
  }
  return found;
}

const textOrNull = (value: unknown) =>
  typeof value === "string" ? value : null;

// `railpack prepare --info-out`: resolvedPackages maps mise tool names to what Railpack asked for
// and the version it installs.
export function runtimesFromRailpackInfo(text: string | null): RuntimeFact[] {
  if (!text) return [];
  let info: unknown;
  try {
    info = JSON.parse(text);
  } catch {
    return [];
  }
  const packages =
    info && typeof info === "object" && "resolvedPackages" in info
      ? info.resolvedPackages
      : null;
  if (!packages || typeof packages !== "object") return [];
  const found: RuntimeFact[] = [];
  for (const [tool, value] of Object.entries(packages)) {
    if (!value || typeof value !== "object") continue;
    const pkg = value as Record<string, unknown>;
    const version = textOrNull(pkg.resolvedVersion);
    if (!version) continue;
    const row = fact(
      tool,
      version,
      textOrNull(pkg.source),
      textOrNull(pkg.requestedVersion),
    );
    if (row) found.push(row);
  }
  return found;
}

// Railpack's own record wins over the image env for the same tool.
export async function detectRuntimes(
  ctx: Pick<HostContext, "run" | "files">,
  input: { image: string; railpackInfoPath: string | null },
): Promise<RuntimeFact[]> {
  const railpack = input.railpackInfoPath
    ? runtimesFromRailpackInfo(await ctx.files.read(input.railpackInfoPath))
    : [];
  const inspected = await ctx.run("docker", [
    "image",
    "inspect",
    "--format",
    "{{json .Config.Env}}",
    input.image,
  ]);
  let env: string[] = [];
  if (inspected.code === 0) {
    try {
      const parsed = JSON.parse(inspected.stdout) as unknown;
      if (Array.isArray(parsed)) {
        env = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      env = [];
    }
  }
  const byTool = new Map<string, RuntimeFact>();
  for (const row of [...runtimesFromEnv(env), ...railpack]) {
    byTool.set(row.tool, row);
  }
  return [...byTool.values()].slice(0, MAX_RUNTIMES);
}
