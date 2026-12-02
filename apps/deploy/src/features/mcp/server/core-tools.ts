import { z } from "zod/v4";
import { AUDIT_EVENT_TYPES } from "~/features/audit/audit";
import { listAuditEvents } from "~/features/audit/server/service";
import { listLocations } from "~/features/locations/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";
import { approvalUrl, planForAgent } from "~/features/mcp/server/tool-results";
import {
  executePlan,
  getPlan,
  listPendingPlans,
} from "~/features/operations/server/service";
import { getWorkspace } from "~/features/workspaces/server/service";

const planIdInput = z.object({
  planId: z.uuid().describe("The planId from an earlier tool result."),
});

export const getWorkspaceTool = defineMcpTool({
  name: "get_workspace",
  title: "Get workspace",
  description:
    "Shows the Soroi Deploy workspace this connection acts on: its name, status and member count. A suspended workspace can be read but not changed.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace, actor }) => {
    const details = await getWorkspace(db, workspace.id);
    const role =
      details?.members.find((member) => member.userId === actor.userId)?.role ??
      null;
    return {
      text: `Workspace "${workspace.name}" is ${workspace.status}.`,
      data: {
        id: workspace.id,
        name: workspace.name,
        status: workspace.status,
        yourRole: role,
        memberCount: details?.members.length ?? 0,
        access: actor.scope === "write" ? "read-write" : "read-only",
        autoApproveSpendCapCents: actor.spendCapCents,
      },
    };
  },
});

export const listLocationsTool = defineMcpTool({
  name: "list_locations",
  title: "List locations",
  description:
    "Lists the data center locations where Soroi Deploy can run servers, with their codes (for example fsn1), cities and network zones.",
  access: "read",
  input: z.object({}),
  run: () => {
    const locations = listLocations();
    return Promise.resolve({
      text: `${locations.length} locations.`,
      data: locations,
    });
  },
});

export const listAuditEventsTool = defineMcpTool({
  name: "list_audit_events",
  title: "List audit events",
  description:
    "Lists the workspace audit log, newest first: who planned, approved, rejected or ran which change. Pass nextCursor from the previous result to read older events.",
  access: "read",
  input: z.object({
    limit: z.number().int().min(1).max(50).default(20),
    cursor: z.uuid().optional().describe("nextCursor from the last page."),
    type: z.enum(AUDIT_EVENT_TYPES).optional(),
  }),
  run: async ({ db, workspace }, input) => {
    const page = await listAuditEvents(db, workspace.id, input);
    return {
      text: `${page.items.length} events.`,
      data: {
        events: page.items.map((event) => ({
          id: event.id,
          at: event.createdAt.toISOString(),
          type: event.type,
          actor: {
            type: event.actorType,
            name: event.actorName ?? event.actorLabel,
          },
          subject: {
            type: event.subjectType,
            id: event.subjectId,
            label: event.subjectLabel,
          },
          changes: event.changes,
          details: event.details,
        })),
        nextCursor: page.nextCursor,
      },
    };
  },
});

export const listPendingApprovalsTool = defineMcpTool({
  name: "list_pending_approvals",
  title: "List pending approvals",
  description:
    "Lists plans in this workspace that wait for a person to approve them in Soroi Deploy, newest first, with their approval links.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace, baseUrl }) => {
    const plans = await listPendingPlans(db, workspace.id);
    return {
      text:
        plans.length === 0
          ? "No plans wait for approval."
          : `${plans.length} plans wait for approval.`,
      data: plans.map((plan) => ({
        ...planForAgent(plan),
        approvalUrl: approvalUrl(baseUrl, plan.id),
      })),
    };
  },
});

export const getPlanStatusTool = defineMcpTool({
  name: "get_plan_status",
  title: "Get plan status",
  description:
    "Shows the status of a plan: pending (waits for approval), approved, executing, executed, rejected, failed or expired. Call it after the user approves a plan in Soroi Deploy. An executed plan includes its result.",
  access: "read",
  input: planIdInput,
  run: async ({ db, workspace, baseUrl }, input) => {
    const plan = await getPlan(db, {
      planId: input.planId,
      workspaceId: workspace.id,
    });
    if (!plan) {
      return { isError: true, text: "Plan not found in this workspace." };
    }
    return {
      text: `Plan "${plan.summary}" is ${plan.status}.`,
      data: {
        ...planForAgent(plan),
        approvalUrl:
          plan.status === "pending" ? approvalUrl(baseUrl, plan.id) : null,
        result: plan.status === "executed" ? plan.result : null,
        error: plan.error,
      },
    };
  },
});

export const executeApprovedPlanTool = defineMcpTool({
  name: "execute_approved_plan",
  title: "Execute approved plan",
  description:
    'Runs a plan that this agent created and a person already approved in Soroi Deploy. Use it when get_plan_status says "approved". It cannot approve plans.',
  access: "write",
  input: planIdInput,
  run: async ({ db, workspace, actor, operations }, input) => {
    const plan = await getPlan(db, {
      planId: input.planId,
      workspaceId: workspace.id,
    });
    // An agent may only run its own plans, never plans of people or other agents.
    if (plan?.actor.type !== "mcp" || plan.actor.tokenId !== actor.tokenId) {
      return {
        isError: true,
        text: "Plan not found. This agent can only run plans it created.",
      };
    }
    const result = await executePlan(
      db,
      { planId: plan.id, workspace, actor },
      operations,
    );
    if (!result.ok) {
      return {
        isError: true,
        text: `Soroi Deploy did not run the plan: ${result.message}`,
        data: { status: "refused", reason: result.reason, planId: plan.id },
      };
    }
    return {
      text: `Done: ${result.plan.summary}`,
      data: {
        status: "executed",
        plan: planForAgent(result.plan),
        result: result.result,
      },
    };
  },
});

export const coreTools = [
  getWorkspaceTool,
  listLocationsTool,
  listAuditEventsTool,
  listPendingApprovalsTool,
  getPlanStatusTool,
  executeApprovedPlanTool,
];
