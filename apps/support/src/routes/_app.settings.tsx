import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { CHANNEL_KINDS } from "~/features/channels/channel-kinds";
import { SettingsPage } from "~/features/inbox/components/SettingsPage";

const searchSchema = z.object({
  // The Facebook login comes back with one of these.
  connect: z.enum(CHANNEL_KINDS).optional().catch(undefined),
  channels: z
    .enum(["off", "admins", "expired", "cancelled", "failed"])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute("/_app/settings")({
  validateSearch: searchSchema,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.inbox.get.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.channels.list.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Settings · Soroi Support" }] }),
  component: SettingsPage,
});
