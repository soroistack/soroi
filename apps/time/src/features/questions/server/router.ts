import { z } from "zod/v4";
import { isDate } from "~/features/clock/zone";
import {
  askQuestion,
  getQuestion,
  listQuestions,
  replyToQuestion,
  setQuestionStatus,
  unreadCount,
} from "~/features/questions/server/service";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

const bodySchema = z.string().trim().min(1, "Write something.").max(4000);
const questionInput = z.object({ questionId: z.uuid() });

export const questionsRouter = createTRPCRouter({
  list: memberProcedure
    .input(z.object({ status: z.enum(["open", "resolved", "all"]).optional() }))
    .query(({ ctx, input }) => listQuestions(ctx.db, ctx.actor, input)),

  unread: memberProcedure.query(({ ctx }) => unreadCount(ctx.db, ctx.actor)),

  get: memberProcedure
    .input(questionInput)
    .query(({ ctx, input }) =>
      getQuestion(ctx.db, ctx.actor, input.questionId),
    ),

  ask: adminProcedure
    .input(
      z.union([
        z.object({ entryId: z.uuid(), body: bodySchema }),
        z.object({
          personId: z.uuid(),
          from: z.string().refine(isDate),
          to: z.string().refine(isDate),
          body: bodySchema,
        }),
      ]),
    )
    .mutation(({ ctx, input }) => askQuestion(ctx.db, ctx.actor, input)),

  reply: memberProcedure
    .input(questionInput.extend({ body: bodySchema }))
    .mutation(({ ctx, input }) =>
      replyToQuestion(ctx.db, ctx.actor, input.questionId, input.body),
    ),

  setStatus: adminProcedure
    .input(questionInput.extend({ status: z.enum(["open", "resolved"]) }))
    .mutation(({ ctx, input }) =>
      setQuestionStatus(ctx.db, ctx.actor, input.questionId, input.status),
    ),
});
