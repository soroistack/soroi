import {
  newWebhookSecret,
  webhookSettings,
} from "~/features/git/server/service";
import { createTRPCRouter, manageProcedure } from "~/platform/trpc";

export const gitRouter = createTRPCRouter({
  webhook: manageProcedure.query(({ ctx }) =>
    webhookSettings(ctx.workspace.id),
  ),

  newSecret: manageProcedure.mutation(({ ctx }) =>
    newWebhookSecret(ctx.workspace.id),
  ),
});
