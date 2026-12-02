import type { McpTool } from "~/features/mcp/server/define-mcp-tool";
import type { McpScope } from "~/features/operations/operations";
import type { OperationDefinition } from "~/features/operations/server/define-operation";
import type { OperationRegistry } from "~/features/operations/server/registry";
import { appDatabaseTools } from "~/features/app-databases/server/mcp-tools";
import { appTools } from "~/features/apps/server/mcp-tools";
import { certificateTools } from "~/features/certificates/server/mcp-tools";
import { databaseTools } from "~/features/databases/server/mcp-tools";
import { dnsTools } from "~/features/dns/server/mcp-tools";
import { domainTools } from "~/features/domains/server/mcp-tools";
import { firewallTools } from "~/features/firewalls/server/mcp-tools";
import { ipTools } from "~/features/ips/server/mcp-tools";
import { loadBalancerTools } from "~/features/load-balancers/server/mcp-tools";
import { coreTools } from "~/features/mcp/server/core-tools";
import { operationToolOutput } from "~/features/mcp/server/tool-results";
import { networkTools } from "~/features/networks/server/mcp-tools";
import { offsiteBackupTools } from "~/features/offsite-backups/server/mcp-tools";
import { runOperation } from "~/features/operations/server/service";
import { placementGroupTools } from "~/features/placement-groups/server/mcp-tools";
import { serverTools } from "~/features/servers/server/mcp-tools";
import { snapshotTools } from "~/features/snapshots/server/mcp-tools";
import { storageBoxTools } from "~/features/storage-boxes/server/mcp-tools";
import { volumeTools } from "~/features/volumes/server/mcp-tools";

// Hand-written tools. Each feature adds its read tools here, like operations in the operations registry.
export const registeredTools: McpTool[] = [
  ...coreTools,
  ...serverTools,
  ...volumeTools,
  ...snapshotTools,
  ...placementGroupTools,
  ...networkTools,
  ...firewallTools,
  ...ipTools,
  ...databaseTools,
  ...dnsTools,
  ...domainTools,
  ...loadBalancerTools,
  ...certificateTools,
  ...storageBoxTools,
  ...appTools,
  ...appDatabaseTools,
  ...offsiteBackupTools,
];

// "sshKey.create" becomes "ssh_key_create".
export function operationToolName(operationName: string) {
  return operationName
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

export function toolNameOf(
  operation: Pick<OperationDefinition, "name" | "toolName">,
) {
  return operation.toolName ?? operationToolName(operation.name);
}

function operationTitle(operationName: string) {
  const words = operationToolName(operationName).replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const APPROVAL_NOTE =
  "Soroi Deploy plans the change first. Free changes run at once. Paid changes run at once only within this connection's monthly auto-approve cap. Other paid changes and every destructive change return an approval link: the user approves it in Soroi Deploy, then you call get_plan_status.";

export function operationTool(operation: OperationDefinition): McpTool {
  return {
    name: toolNameOf(operation),
    title: operationTitle(operation.name),
    description: `${operation.description} ${APPROVAL_NOTE}`,
    access: "write",
    input: operation.input,
    run: async (ctx, input) =>
      operationToolOutput(
        await runOperation(
          ctx.db,
          {
            workspace: ctx.workspace,
            actor: ctx.actor,
            operation: operation.name,
            input,
          },
          ctx.operations,
        ),
        ctx.baseUrl,
      ),
  };
}

// Every operation becomes a write tool. Hand-written tools come after them.
export function buildTools(operations: OperationRegistry, tools: McpTool[]) {
  const all = [
    ...[...operations.values()]
      .filter((operation) => !operation.hiddenFromTools)
      .map(operationTool),
    ...tools,
  ];
  const names = new Set<string>();
  for (const tool of all) {
    if (names.has(tool.name)) {
      throw new Error(`MCP tool "${tool.name}" is registered twice.`);
    }
    names.add(tool.name);
  }
  return all;
}

// A read-only connection sees only read tools. Write tools are not listed and cannot be called.
export function toolsForScope(tools: McpTool[], scope: McpScope) {
  return scope === "write"
    ? tools
    : tools.filter((tool) => tool.access === "read");
}
