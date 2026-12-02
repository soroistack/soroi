import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "~/features/profile/components/ProfilePage";
import { getProfile } from "~/features/profile/functions";

export const Route = createFileRoute("/_app/profile/")({
  loader: () => getProfile(),
  head: () => ({ meta: [{ title: "Profile · Soroi Account" }] }),
  component: ProfilePage,
});
