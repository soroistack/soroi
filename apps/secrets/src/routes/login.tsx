import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { LoginPage } from "~/features/session/components/LoginPage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({ next: z.string().startsWith("/").optional() }),
  beforeLoad: async ({ search }) => {
    if (await getSession()) throw redirect({ href: search.next ?? "/" });
  },
  head: () => ({ meta: [{ title: "Sign in · Kura" }] }),
  component: LoginPage,
});
