import { createPlanProcedures } from "~/features/operations/server/plan-procedures";
import { listSshKeys } from "~/features/ssh-keys/server/service";
import {
  planSshKeyInput,
  SSH_KEY_OPERATIONS,
} from "~/features/ssh-keys/ssh-keys";
import { createTRPCRouter, workspaceProcedure } from "~/platform/trpc";

export const sshKeysRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listSshKeys(ctx.db, ctx.workspace.id),
  ),

  ...createPlanProcedures(planSshKeyInput, SSH_KEY_OPERATIONS),
});
