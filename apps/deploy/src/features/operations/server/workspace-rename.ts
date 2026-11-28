import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { Workspace } from "~/features/workspaces/server/schema";

// Built-in operation that proves the plan, approve and execute flow. Free and not destructive.
export const workspaceRename = defineOperation({
  name: "workspace.rename",
  description: "Renames the current workspace. Free and reversible.",
  input: z.object({ name: z.string().trim().min(1).max(80) }),
  plan: ({ workspace }, input) => {
    const line = `Rename workspace "${workspace.name}" to "${input.name}"`;
    return Promise.resolve({
      summary: line,
      effects: [line],
      destructive: false,
      paid: false,
      cost: FREE,
      subject: { type: "workspace", id: workspace.id, label: workspace.name },
    });
  },
  execute: async ({ db, workspace }, input) => {
    const [renamed] = await db
      .update(Workspace)
      .set({ name: input.name })
      .where(eq(Workspace.id, workspace.id))
      .returning({ id: Workspace.id, name: Workspace.name });
    if (!renamed) throw new Error("Workspace to rename does not exist.");
    return renamed;
  },
});
