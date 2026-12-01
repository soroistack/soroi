import { appUrl } from "@soroi/suite";

// The domain the apps run under. Local dev uses <app>.soroi.localhost.
export const SOROI_DOMAIN: string =
  import.meta.env.VITE_SOROI_DOMAIN ?? "soroi.localhost";

export const brand = {
  title: "Soroi: all your dev tools, in one place",
  name: "Soroi",
  description:
    "All your dev tools, in one place. Notes, issues, translations, secrets, analytics, error tracking and design today, with git hosting and deploys on the way.",
  domain: "soroi.dev",
  signInHref: appUrl("account", SOROI_DOMAIN, "/login"),
};
