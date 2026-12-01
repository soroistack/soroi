import { appUrl } from "@soroi/suite";

// The domain the apps run under. Local dev uses <app>.soroi.localhost.
export const SOROI_DOMAIN: string =
  import.meta.env.VITE_SOROI_DOMAIN ?? "soroi.localhost";

export const brand = {
  name: "Soroi",
  description:
    "Notes and issues today, with git, deploys, errors and analytics on the way. One login and one set of workspaces.",
  domain: "soroi.dev",
  signInHref: appUrl("account", SOROI_DOMAIN, "/login"),
};
