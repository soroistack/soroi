# @soroi/suite

Data shared by the Soroi apps: the app list, URLs, the logo family and the workspace type. The switchers and the header live in `@soroi/ui`.

Apps link it with `"@soroi/suite": "link:../../packages/suite"`. It has no React code. Plain Node scripts import `@soroi/suite/urls`, which also skips the logo files.

Every e-mail that an app sends goes through `renderEmail` from `@soroi/suite/email`. It holds the look; the app gives only the text.

The logos in `src/logos` are the source. `pnpm sync:logos` copies each one to its app as `public/favicon.svg`.
