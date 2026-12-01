import { createFileRoute } from "@tanstack/react-router";
import { ForgotPasswordPage } from "~/features/session/components/ForgotPasswordPage";
import { getSignInOptions } from "~/features/session/functions";

export const Route = createFileRoute("/forgot-password")({
  loader: () => getSignInOptions(),
  head: () => ({ meta: [{ title: "Reset your password · Soroi Account" }] }),
  component: ForgotPasswordPage,
});
