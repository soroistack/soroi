# After the first launch (owner's wishes, 2026-12-01)

Not started. Each step that changes production needs the owner's yes.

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

- Web apps: `/` of [app].soroi.dev is the landing page for signed-out people and the app for signed-in people. Today signed-out people go straight to the login page.
- The pages share one template in `@soroi/ui` and take their texts from one catalog, so an app's page is a text file and screenshots.
- Desktop apps: proposal desktop.soroi.dev/[app]. It needs no DNS per app. The other choice is [app].soroi.dev, where `notes` would mean two apps.
- soroi.dev and desktop.soroi.dev link to these pages.

## 3. Self-hosting, low-key

The cloud is what the site sells. Self-hosting is for people who search for it.

- Each app's README and a docs page `/docs/self-hosting` describe it. It is indexed, but no menu, landing page or button links to it.
- One Compose file: Postgres, Account and the chosen apps. Git keeps its own mode.
- Soroi Git's landing page has a self-host section today (`SelfHostSection.tsx`). Move its text to the docs page.
- Needed first: the domain must be a run-time setting (`VITE_SOROI_DOMAIN` is baked in at build time), public images, sign-up for the first owner without e-mail (`pnpm user:create` in the image), and the app switcher must show only the apps that run.
