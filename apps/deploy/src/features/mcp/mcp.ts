import { accountUrl } from "~/features/accounts/accounts";

// Agents connect to Soroi MCP in Account. Its page shows the setup and what agents may do.
export function aiAgentsUrl() {
  return accountUrl("/agents");
}
