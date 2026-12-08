# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login comes from `@soroi/auth`. sharp, ffmpeg and ffprobe handle the files.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Feed shares memes, videos and links with friends in groups (KAA-56). The phone app is KAA-57. Do not add public posts, follows, direct messages, push notifications or a model of any kind without a decision in KAA-56.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. Types for the UI come from `platform/router-types.ts`. Browser-safe shared code sits next to the folders: `links/providers.ts`, `posts/reactions.ts`, `members/names.ts`.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects. The feed polls every 20 seconds.
- Relative times ("5 min") are measured against `now` from the server's query, so the server and the browser render the same text.

## Data rules

- Tables live in the Postgres schema `feed` of the shared `soroi` database. Migrations go to `drizzle.__feed_migrations`.
- Feed ignores workspaces (KAA-56, 2026-12-08), like Split and Photos: friends share a group without sharing a workspace. A group belongs to its members. The header has no workspace switcher, and Feed works for an account without a workspace.
- `member.userId` is a Soroi account in the group. A row with only `email` is an invite that waits. `claimInvites` on `groups.list` turns it into a membership when someone signs in with that verified e-mail.
- The maker of a group is its owner. Only the owner renames, deletes, removes members and sees or renews the invite link. Any member adds people they know (`peopleKnownTo`: a shared workspace or Feed group) and invites by e-mail. When the owner leaves, the member who joined first becomes owner. The last member out deletes the group.
- The invite link is `/join/<group.inviteToken>`. A new link replaces the token, so the old link stops working.
- A post shows to the members of the groups in `post_group`, and to its author. Every read of posts, comments, reactions and files goes through `canSeePost`. Add it to any new query.
- A post lists only the viewer's own groups. Comments and reactions belong to the post, so people in different groups of one post see each other's comments.
- `groups.people` returns names only. Friends of friends never see each other's e-mail.
- Deleting a group deletes the posts that were in no other group. Deleting a post sets `media.postId` to null.

## Files

- Uploads are one raw `POST /api/upload` per file (images up to 30 MB, videos up to 300 MB). The server writes `MEDIA_DIR/<id[0:2]>/<id>/original`, plus `display.webp` (1600 px, animated GIFs stay animated) or `poster.webp` for videos. Width and height are stored, so a post never changes height as it loads.
- A file has no post until the post is shared. `server-plugins/media-purge.ts` deletes files without a post after a day, hourly.
- `/media/:id/:variant` is a plain Nitro route. Uploads go to their owner and to people who see the post. Link pictures (`/media/<link id>/link`) go to anyone signed in.
- Videos are not transcoded. A file the browser cannot play (some HEVC `.mov`) shows its poster and plays after download.

## Link cards

- `links.preview` runs when a link is pasted. Sharing calls the same `linkPreview`, so the server never trusts a card from the browser. One `link` row per normalized URL; it is fetched again after a day.
- YouTube, TikTok, X and Reddit come from their oEmbed endpoints. Instagram answers servers with nothing, so its card comes from the link itself (post, reel, story, account). Other links come from the page's Open Graph tags.
- The picture is copied into `MEDIA_DIR/links/` as WebP. Tiny pictures (tracking pixels) are skipped.
- Every fetch goes through `safe-fetch.ts`: http and https on ports 80 and 443 only, no passwords in links, DNS checked at connect time against private, loopback, link-local and other reserved ranges, every redirect checked again, 1 MB per page, 12 MB per picture, 6 to 8 seconds. Feed sends an honest user agent and never pretends to be another crawler.

## MCP

`/mcp` serves `list_groups`, `list_feed`, `get_post` (read) and `share_link`, `add_comment`, `react` (write) with Account's relay token. Read access hides the write tools.
