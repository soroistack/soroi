import type { OperationDefinition } from "~/features/operations/server/define-operation";
import { workspaceRename } from "~/features/operations/server/workspace-rename";

export type OperationRegistry = ReadonlyMap<string, OperationDefinition>;

export function createRegistry(operations: OperationDefinition[]) {
  const registry = new Map<string, OperationDefinition>();
  for (const operation of operations) {
    if (registry.has(operation.name)) {
      throw new Error(`Operation "${operation.name}" is registered twice.`);
    }
    registry.set(operation.name, operation);
  }
  return registry satisfies OperationRegistry;
}

// Every operation the UI, MCP and the assistant can run. Each feature adds its operations here.
export const operationRegistry: OperationRegistry = createRegistry([
  workspaceRename,
]);
