# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Ads is one calm place for Google Ads and Meta: results and spend per campaign, a month budget per platform, daily budgets, pause and resume, ads from Soroi Posts, boosts of Facebook and Instagram posts, a calendar of the month, and approvals for agent changes (KAA-85). No targeting, keywords, audiences, bidding or campaign creation without a decision in KAA-85: the platforms do those differently, and the point is to stay simple. The phone app is KAA-87. Posts on own profiles and answers to threads are in Soroi Posts.

The app's id is `ads`, but its host is `campaigns.`: ad blockers stop everything from `ads.` hosts.

## Platforms

- Every call to Google or Meta goes through `PlatformApi` (`features/platforms/server/platform-api.ts`). Google Ads accounts use `features/google/server/google-api.ts`. Accounts with `demo` true use the mock (`mock-api.ts`); only the seed and the tests make them. Meta has no real implementation yet.
- A real account is read-only: `target` in `changes/server/service.ts` refuses every change before it is saved, and the UI links to Google Ads instead. Before writes come, `refuseStale` must read past the 60-second cache in `ads-api.ts`, and a budget with `explicitly_shared` needs its own answer, because it changes several campaigns.
- One Google sign-in (`google_login`) can hold several ad accounts of a workspace. Its refresh token is sealed. Google's revoke ends the access of that person everywhere, so it runs only when no other workspace has the same e-mail.
- A failed platform call fails the whole page with Google's reason in plain words. Totals without one account would look right and be wrong.
- A campaign that was deleted in Google Ads counts as ended, so its spend stays in the month.
- Answers stay in memory for 60 seconds, because Explorer access allows 2,880 requests a day.
- The mock keeps its own tables (`mock_campaign`, `mock_ad`, `mock_day`, `mock_page`, `mock_page_post`). Only `mock-api.ts` reads or writes them, like a remote API. The demo seed in `accounts/server/service.ts` is the only other writer.
- A boost is a campaign with an end day and the boosted page post. Days after the end day get no rows.
- Days fill in on read, up to now, with the campaign's budget and status at that moment. A paused day gets a zero row, so resuming does not fill the pause. Today grows with the clock and never shrinks.
- Traffic is made up from a seeded hash of the campaign and day (`mock-traffic.ts`), so the numbers stay the same between reads.

## Money and days

- A result is what the platforms count as a conversion. The workspace names it once (`month_budget.result_name`, e.g. "booking"), and the UI uses that word everywhere.
- Amounts are cents. A workspace uses one currency (`month_budget.currency`); every ad account must bill in it.
- Days are `YYYY-MM-DD` in the ad account's time zone, like the platforms report them.
- The forecast is spent so far plus every active daily budget until the campaign or the month ends (`features/budget/forecast.ts`). It is the most the month can cost, not a guess of the average.
- The month and its days are the ones in the first ad account's zone. An account in another zone counts its own days, but only inside that month (`accountRange` in `features/clock/range.ts`).
- Soroi never moves money and never sets a limit on the platform. The month budget only warns.

## Changes

- A change from the app runs at once and is stored as `applied`, with the value it replaced.
- A waiting boost has no campaign yet, so its change holds the page post's id as `campaignId`. Approving it stores the new campaign's id.
- An agent never changes a campaign. Its MCP write tools only make `proposed` changes. A member approves (the platform call runs then) or rejects.
- Every change is saved as `failed` before the platform call and becomes `applied` after it. A crash in between leaves it `failed`, and nothing runs it again. Keep this order in real adapters.
- An approval runs only when the campaign still has the value in `before`. Otherwise "30 to 25" could raise a budget that is 10 by now.
- An adapter throws `TRPCError` with a text for people when the platform refuses a change. Any other error is logged, and people see a fixed text, because it can hold queries or tokens.
- Every member of the workspace may change campaigns and approve. Per-role rights are an open question in KAA-85.

## Soroi Posts

Ads reads `posts.post` and `posts.copy` of the same workspace (raw SQL in `features/posts-link`). Posts' release grants the `soroi_ads` role a few columns of them. Without the grant, Ads shows no posts.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Types for the UI come from `platform/router-types.ts`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.
- Tables live in the Postgres schema `ads` of the shared `soroi` database. Migrations go to `drizzle.__ads_migrations`.
