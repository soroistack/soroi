# @soroi/suite

Shared pieces of the Soroi suite: the app list, the logo family and the ⌘K app switcher.

Apps link it with `"@soroi/suite": "link:../../packages/suite"` and add to their Vite config:

```ts
resolve: { dedupe: ["react", "react-dom"] }
```

and to their `styles.css`, so Tailwind sees the classes:

```css
@source "../../../packages/suite/src";
```

The logos in `src/logos` are the source. `pnpm sync:logos` copies each one to its app as `public/favicon.svg`.
