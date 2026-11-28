import { appUrl } from "@soroi/suite";

// The domain the apps run under. Local dev uses <app>.soroi.localhost.
export const SOROI_DOMAIN: string =
  import.meta.env.VITE_SOROI_DOMAIN ?? "soroi.localhost";

export const brand = {
  name: "Soroi",
  description:
    "Git, deploys, errors, analytics, translations and more, behind one login and one set of workspaces.",
  domain: "soroi.dev",
  signUpHref: appUrl("account", SOROI_DOMAIN, "/signup"),
  signInHref: appUrl("account", SOROI_DOMAIN, "/login"),
};
