import type { Patch } from "~/features/vulnerabilities/server/patches";
import type { FixTab } from "~/features/vulnerabilities/vulnerabilities";

// Tools that exist in Dokkr's MCP server. A test checks each name against the tool registry.
export const PROMPT_TOOLS = [
  "list_servers",
  "get_server",
  "list_apps",
  "get_app",
  "list_deployments",
  "get_deployment_logs",
] as const;

// A prompt for an AI coding agent connected to Dokkr's MCP server. Dokkr's tools can find what is affected,
// but cannot run commands on a server. So the agent patches app code itself and gives the person the server steps.
// Libraries in the apps' own code. Dokkr never reads or changes app code.
const APP_CODE_PRODUCTS = new Set(["React", "Vite", "TanStack", "Laravel"]);

export function aiPromptFor(p: Patch, tabs: FixTab[]) {
  const steps = tabs.flatMap((t) => [
    `${t.tab}:`,
    ...t.steps.map((s) => `- ${typeof s === "string" ? s : `\`${s.cmd}\``}`),
  ]);
  const what = p.malware
    ? "a malicious release"
    : p.exploited
      ? "exploited in the wild"
      : "critical";
  return [
    `Patch ${p.watch} on my Soroi Deploy servers and apps: ${p.alerts.length > 1 ? `${p.alerts.length} vulnerabilities` : p.lead.id}, ${what}.`,
    "",
    "Vulnerabilities:",
    ...p.alerts.map((a) => `- ${a.id}: ${a.title} (${a.url})`),
    "",
    ...(p.affected ? [`Affected versions: ${p.affected}`] : []),
    `Fixed in: ${p.fix ?? "no fixed version yet"}`,
    ...p.distro.map(
      (d) => `${d.watch}: ${d.id} ships ${d.fix ?? "the fix"} (${d.url})`,
    ),
    "",
    ...(APP_CODE_PRODUCTS.has(p.watch)
      ? [
          `${p.watch} is in the apps' own code. Soroi Deploy cannot patch it: the fix is a dependency change in each app's repository.`,
          "",
        ]
      : [
          "Soroi Deploy app servers install Ubuntu security updates and Docker and Caddy patch releases by themselves every day, and Soroi Deploy rebuilds Railpack apps for runtime patches. Its Vulnerabilities page shows what is already patched. Only give me server commands for what is still open.",
          "",
        ]),
    "Use the Soroi Deploy MCP tools:",
    `1. Find what is affected. \`list_servers\` and \`get_server\` show each server and its system. \`list_apps\` and \`get_app\` show each app, its repository and its server. Check which ones run ${p.watch}, and which version.`,
    `2. For an app: open its repository, upgrade ${p.watch} to the fixed version or newer (lockfile, Dockerfile base image or runtime version), commit and push. Soroi Deploy deploys it again. Follow it with \`list_deployments\` and \`get_deployment_logs\` until it is live.`,
    "3. For a server package (installed with apt): Soroi Deploy cannot run commands on a server. Give me the exact commands per server, from the steps below, and say which service each restart touches.",
    "4. If no fix applies yet, suggest a mitigation: turn off the affected feature, or close the port.",
    "5. Tell me what you found, what you changed, and what I must still do by hand. Ask before a reboot or a restart of a database.",
    ...(steps.length ? ["", "Suggested steps:", ...steps] : []),
  ].join("\n");
}
