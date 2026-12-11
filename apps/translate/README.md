# Soroi Translate

One place for an app's texts in every language, with the reason for every change. Linear: TSC-305.

- **Sheet**: one row per key, one column per language. Edit in place, then save the batch with a message.
- **History**: every save is a numbered change set (who, when, via web, CLI or MCP, and why). Every key shows its full history with word diffs.
- **Branches**: like git branches. A feature's texts and new keys go to a branch (`checkout-redesign`), and main stays as it is. The feature's git branch runs `translate pull --branch checkout-redesign`. A branch can start from main or from another branch, and merges into any branch or main as one change set. Merge main into a branch to bring it up to date. A text both sides changed since they split is a conflict: pick one side before the merge. A branch merged into main closes; one merged into another branch stays open.
- **Tree**: the Changes tab draws every change set as a git log graph, with a lane per branch and its forks and merges.
- **`translate` CLI**: pulls the texts into the repo's JSON files (`et.json`, `en.json`, `ru.json`), pushes new keys, and `translate check` fails CI when the files are behind or a text is missing.
- **MCP**: agents read keys and write texts as change sets, e.g. `Added 10 translations, task ABC-42`. They connect to the one Soroi MCP in Soroi Account (`account.soroi.dev/mcp`), which forwards `translate_*` tools to `/mcp` here with a short relay token. `/mcp` accepts no other token.
- **Out of sync**: when one language's text is replaced and the others are not, the others show "may be out of sync" until someone updates them or clicks "Still matches". The sheet can filter for them.
- **Places**: the in-page editor records the pages where it saw a key. Agents add steps to reach a page (`add_key_place`), and the editor shows them when a person looks for the key.
- **Import**: Settings, "Import JSON files" loads existing `et.json`, `en.json`, … once, with a preview first.
- **Paste rows**: on Texts, "Paste rows" takes rows copied from a spreadsheet or CSV (key, then one column per language) and saves them as one change set. New keys are added and texts replaced; empty cells keep the text. A first line like `key,et,en` sets the columns; without it they follow the project's languages.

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

For a feature, work on a branch:

```sh
translate branch checkout-redesign                      # once; --from <branch> starts from another branch
translate push --branch checkout-redesign -m "Checkout texts, task ABC-42"
translate pull --branch checkout-redesign               # the feature's git branch gets the branch's texts
translate merge main --into checkout-redesign           # bring the branch up to date with main
translate merge checkout-redesign -m "Checkout redesign released"   # into its parent; --into <branch> for another
translate pull                                          # main now has them
```

`TRANSLATE_BRANCH=checkout-redesign` sets the branch for every command, e.g. in the feature branch's CI.

AI agents do not use project tokens. They connect to the Soroi MCP in Soroi Account, where the person sets what agents may do per workspace.

## In-app editor

On dev and staging, add `<script src="https://<copydeck>/overlay.js" data-project="<slug>" defer></script>`. People sign in through a Soroi Translate popup, which gives that one origin a 12-hour grant. In edit mode the script matches the page's texts to keys (main's, any open branch's or earlier texts, with `{placeholders}`). It starts as a small dot in the corner. Alt+Shift+E (⌥⇧E on a Mac) turns edit mode on and off, and signs in first if needed. The text under the pointer gets a soft tint, and "Highlight" (on by default) tints all of them. A click opens an editor with every language of the key. Each save is a change set with source "In-page editor" and the person's name; the "Why?" is optional. Other signed-in people on the same page show as live cursors with their names. Elements with `data-copydeck-key="..."` skip the matching. On a site that runs a branch, add `data-branch="<name>"`: the editor saves to that branch, and "Save to" picks another one.

While edit mode is on, the script tells Soroi Translate which keys each page shows. Every key then lists those pages under "Where it shows". Add steps there when a page needs a login or a flow. "Open" goes to `<page>#copydeck-key=<key>`: the script scrolls to the text and opens its editor, or shows the steps and keeps looking while the person clicks through the app.

Try it with the demo shop: `pnpm demo:overlay`, then open http://localhost:3051/?lang=en. The checkout (`/checkout`) needs the bag in the cart, and the account page (`/account`) needs a fake sign-in. Its language files come from `translate pull` in `examples/overlay-demo`.

## Not done yet

- Machine translation suggestions for empty cells.

It also runs on your own server with [`ops/self-host`](../../ops/self-host/README.md).
