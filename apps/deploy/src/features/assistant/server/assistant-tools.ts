import { z } from "zod/v4";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

// Read tools only the in-app assistant gets. They use the MCP tool shape so they share the conversion code.
export const getMonthCostTool = defineMcpTool({
  name: "get_month_cost",
  title: "Get month cost",
  description:
    "Shows this calendar month's cost so far and the projected total for the month in euro cents excluding VAT, per resource, plus the workspace's monthly spend cap.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    // Billing's service reads env at import. A dynamic import keeps unit tests that load the tool list working.
    const { getBillingOverview } =
      await import("~/features/billing/server/service");
    const overview = await getBillingOverview(db, workspace.id);
    return {
      text: `Month to date ${overview.monthToDateCents} cents, projected ${overview.projectedMonthCents} cents (excl. VAT).`,
      data: {
        monthToDateCents: overview.monthToDateCents,
        projectedMonthCents: overview.projectedMonthCents,
        spendCapCents: overview.spendCapCents,
        lines: overview.usage.map((line) => ({
          kind: line.kind,
          label: line.label,
          running: line.running,
          monthToDateCents: line.monthToDateCents,
          projectedCents: line.projectedCents,
          monthlyCents: line.monthlyCents,
        })),
      },
    };
  },
});

export const assistantOnlyTools = [getMonthCostTool];
