import { z } from "zod/v4";
import { LOCALES } from "~/features/i18n/locales";
import { saveUserLocale } from "~/features/i18n/server/service";
import { createTRPCRouter, protectedProcedure } from "~/platform/trpc";

const LOCALE_CODES = LOCALES.map((locale) => locale.code);

export const i18nRouter = createTRPCRouter({
  // The browser sets the cookie itself. This copy is only for e-mails.
  setLocale: protectedProcedure
    .input(z.object({ locale: z.enum(LOCALE_CODES) }))
    .mutation(async ({ ctx, input }) => {
      await saveUserLocale(ctx.db, ctx.user.id, input.locale);
    }),
});
