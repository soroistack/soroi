import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ResetPasswordPage } from "~/features/session/components/ResetPasswordPage";

export const Route = createFileRoute("/reset-password")({
  validateSearch: z.object({ token: z.string().catch("") }),
  // The link in the e-mail holds the token.
  headers: () => ({ "referrer-policy": "no-referrer" }),
  head: () => ({ meta: [{ title: "New password · Soroi Account" }] }),
  component: ResetPasswordPage,
});
