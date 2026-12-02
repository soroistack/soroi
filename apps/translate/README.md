# Copydeck

One place for an app's texts in every language, with the reason for every change. Linear: TSC-305.

- **Sheet**: one row per key, one column per language. Edit in place, then save the batch with a message.
- **History**: every save is a numbered change set (who, when, via web, CLI or MCP, and why). Every key shows its full history with word diffs.
- **Drafts**: texts for a coming release. `translate pull` keeps writing the live texts until someone publishes the drafts (all, or one draft group).
- **`translate` CLI**: pulls the texts into the repo's JSON files (`et.json`, `en.json`, `ru.json`), pushes new keys, and `translate check` fails CI when the files are behind or a text is missing.
- **MCP**: agents read keys and write texts as change sets, e.g. `Added 10 translations, task ABC-42`. They connect to the one Soroi MCP in Soroi Account (`account.soroi.dev/mcp`), which forwards `translate_*` tools to `/mcp` here with a short relay token. `/mcp` accepts no other token.
- **Out of sync**: when one language's text is replaced and the others are not, the others show "may be out of sync" until someone updates them or clicks "Still matches". The sheet can filter for them.
- **Comments** on every key: how long a text may be, what it means.
- **Where it shows**: every key lists the pages where the in-page editor saw it, with steps to get there when the page needs a login or a flow. "Open" goes to that page and points the editor at the text.
- **Import**: Settings, "Import JSON files" loads existing `et.json`, `en.json`, … once, with a preview first.

## Run locally

```sh
pnpm install
cp .env.example .env          # the shared suite database on localhost:5432 (soroi); .env.test uses soroi_translate_test
# Node 24 (fnm use 24). Run `pnpm db:migrate && pnpm seed` in apps/account first: it makes the people and the Acme workspace.
pnpm db:migrate && pnpm db:migrate:test
pnpm seed                     # demo-shop in Acme; sign in as mari@soroi.test, password soroi-demo-2026
pnpm dev                      # http://translate.soroi.localhost:3055
```

`pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test` must pass.

## Use it in an app repo

Create a token in the project's Settings. Then in the app repo:

```sh
curl -fsSL https://<copydeck>/cli/translate.mjs -o scripts/translate.mjs
node scripts/translate.mjs init --url https://<copydeck> --project <slug> --files src/locales/{locale}.json
echo "TRANSLATE_TOKEN=cdk_..." >> .env.local
node scripts/translate.mjs pull
```

Add `"translate": "node scripts/translate.mjs"` to `package.json`, so `bun translate pull` and `npm run translate pull` work. In CI, run `node scripts/translate.mjs check` with `TRANSLATE_TOKEN` as a secret.

AI agents do not use project tokens. They connect to the Soroi MCP in Soroi Account, where the person sets what agents may do per workspace.

## In-app editor

On dev and staging, add `<script src="https://<copydeck>/overlay.js" data-project="<slug>" defer></script>`. People sign in through a Copydeck popup, which gives that one origin a 12-hour grant. In edit mode the script matches the page's texts to keys (current, draft or earlier texts, with `{placeholders}`). The text under the pointer gets a soft tint, "Highlight" tints all of them, and the minus button hides Copydeck to a dot. A click opens an editor with every language of the key. Each save is a change set with source "In-page editor" and the person's name. Elements with `data-copydeck-key="..."` skip the matching.

While edit mode is on, the script tells Copydeck which keys each page shows. Every key then lists those pages under "Where it shows". Add steps there when a page needs a login or a flow. "Open" goes to `<page>#copydeck-key=<key>`: the script scrolls to the text and opens its editor, or shows the steps and keeps looking while the person clicks through the app.

Try it with the demo shop: `pnpm demo:overlay`, then open http://localhost:3051/?lang=en. The checkout (`/checkout`) needs the bag in the cart, and the account page (`/account`) needs a fake sign-in. Its language files come from `translate pull` in `examples/overlay-demo`.

## Not done yet

- Machine translation suggestions for empty cells.
