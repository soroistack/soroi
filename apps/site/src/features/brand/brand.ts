import { appUrl } from "@soroi/suite";

// The domain the apps run under. Local dev uses <app>.soroi.localhost.
export const SOROI_DOMAIN: string =
  import.meta.env.VITE_SOROI_DOMAIN ?? "soroi.localhost";

export const brand = {
  title: "Soroi: all your apps, one login",
  name: "Soroi",
  description:
    "All your apps, one login. Notes, docs, sheets, passwords, photos, calendar, chat, git and deploys, for you alone, your family or your whole team.",
  domain: "soroi.dev",
  signInHref: appUrl("account", SOROI_DOMAIN, "/login"),
};
