export function connectPrompt({
  baseUrl,
  slug,
  locales,
  sourceLocale,
}: {
  baseUrl: string;
  slug: string;
  locales: string[];
  sourceLocale: string;
}) {
  return `Connect this repo to the Soroi Translate project "${slug}" (${baseUrl}/p/${slug}). Its languages are ${locales.join(", ")}, and ${sourceLocale} is the source language.

1. Download the translate CLI: curl -fsSL ${baseUrl}/cli/translate.mjs -o scripts/translate.mjs
2. Find the app's language files. If it has none, use src/locales/{locale}.json. If the app has no i18n library yet, ask me before you add one.
3. Run: node scripts/translate.mjs init --url ${baseUrl} --project ${slug} --files <path with {locale}>. Add --flat when the files use flat keys like "nav.cart" instead of nested objects.
4. Add "translate": "node scripts/translate.mjs" to the package.json scripts.
5. Check that .env.local has TRANSLATE_TOKEN and that .env.local is in .gitignore. If the token is missing, ask me for it.
6. If the repo already has texts, send them with: translate push -m "Import existing texts". Then run: translate pull.
7. Add a CI step that runs node scripts/translate.mjs check with TRANSLATE_TOKEN from a CI secret. Tell me the secret name to add.

After this, add and change texts with the Soroi MCP translate tools (upsert_translations, with a message that says why), not by editing the language files. Then run translate pull. Give every new text in all languages.`;
}
