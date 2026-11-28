import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SignupPage } from "~/features/session/components/SignupPage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/signup")({
  validateSearch: z.object({ next: z.string().startsWith("/").optional() }),
  beforeLoad: async ({ search }) => {
    if (await getSession()) throw redirect({ href: search.next ?? "/" });
  },
  head: () => ({ meta: [{ title: "Sign up · Kura" }] }),
  component: SignupPage,
});
