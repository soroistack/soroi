# After the first launch (owner's wishes, 2026-12-01)

Section 2 is done, the rest is not started. Each step that changes production needs the owner's yes.

## 1. Everything under [app].soroi.dev

Stop the stand-alone pages of the apps and move them to their Soroi address.

| Today | Goes to | Must keep working |
| --- | --- | --- |
| git.kaarel.dev | git.soroi.dev | git remotes and tokens (119 MB of data, migration not written) |
| glance.kaarel.dev | analytics.soroi.dev | `/script.js` and the collect endpoint of sites that use them |
| dokkr.kaarel.dev | deploy.soroi.dev | agents, webhooks and the MCP (`deploy-central-login.md`) |
| lookout.kaarel.dev | Lookout's page of Soroi Desktop | plain redirect |
| kanbanana.kaarel.dev | issues.soroi.dev | nothing, its DNS is gone |
| auth.kaarel.dev | an address under soroi.dev, to be chosen | links from npm, so a redirect |

Done 2026-12-08 (KAA-68). The old apps and their DNS are gone, with no redirects (owner's choice). auth.kaarel.dev moved to auth.soroi.dev.

## 2. A landing page per app and per desktop app

Done (KAA-69).

- Web apps: `/` of [app].soroi.dev is the landing page for signed-out people and the app for signed-in people. Map needs no sign-in, so it has none. Account opens on its login page.
- `LandingPage` in `@soroi/ui` is the template. Its texts are in `packages/ui/src/landing/landing-content.ts`, and each app adds its screenshots in `features/landing/shots`. Git and Deploy keep their own pages.
- Desktop apps: desktop.soroi.dev/[app], from the catalog in `site/src/features/landing/apps.ts` of soroi-desktop.
- The apps in `desktopApps` of `@soroi/suite` (Notes, Sheets, Docs, Secrets, Time) link their web landing page to their desktop page, and back. soroi.dev links each app card to its landing page and to its desktop page.

## 3. Self-hosting, low-key

The cloud is what the site sells. Self-hosting is for people who search for it.

- The guide is `ops/self-host/README.md` in the repo. Each app README ends with one sentence that links to it, and the site mentions it once, inside the text of the Open source section. No page, heading, menu item or button of its own.
- One Compose file: Postgres, Account and the chosen apps. Git keeps its own mode.
- Soroi Git's landing page has a self-host section today (`SelfHostSection.tsx`). Move its text to the guide.
- Needed first: the domain must be a run-time setting (`VITE_SOROI_DOMAIN` is baked in at build time), public images, sign-up for the first owner without e-mail (`pnpm user:create` in the image), and the app switcher must show only the apps that run.
