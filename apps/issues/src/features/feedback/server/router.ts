import { feedbackTeamInput } from "~/features/feedback/feedback";
import {
  feedbackProjects,
  setFeedbackTeam,
} from "~/features/feedback/server/service";
import { createTRPCRouter, manageProcedure } from "~/platform/trpc";

export const feedbackRouter = createTRPCRouter({
  projects: manageProcedure.query(({ ctx }) =>
    feedbackProjects(ctx.workspace.id),
  ),

  setTeam: manageProcedure
    .input(feedbackTeamInput)
    .mutation(({ ctx, input }) => setFeedbackTeam(ctx.workspace.id, input)),
});
