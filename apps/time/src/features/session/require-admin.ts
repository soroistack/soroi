import type { SessionData } from "~/features/session/functions";
import { redirect } from "@tanstack/react-router";

// Admin pages send members back to their own timer.
export function requireAdmin(context: {
  session: SessionData;
  landing: boolean;
}) {
  if (context.landing || !context.session.isAdmin) throw redirect({ to: "/" });
}
