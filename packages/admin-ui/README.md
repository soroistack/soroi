# @soroi/admin-ui

React components for admin panels. UI only: no auth, no data layer, no server. The app passes data and callbacks in; the package renders them, so every admin has the same layout and behaviour.

Stack: React 19, Tailwind CSS 4, Base UI, lucide icons, sonner toasts, cmdk.

## Setup

1. Add the package and its peers: `react`, `react-dom`, `tailwindcss` 4.
2. In the admin stylesheet:

   ```css
   @import "tailwindcss";
   @import "@soroi/admin-ui/styles.css";
   @import "@fontsource-variable/dm-sans";
   @import "@fontsource-variable/jetbrains-mono";
   ```

   Load it for admin routes only. Its token names (`surface`, `fg`, `accent`) can clash with a public site's theme.

3. Wrap the admin in `AdminProvider` and pass the router's link:

   ```tsx
   <AdminProvider
     linkComponent={({ href, ...props }) => <Link to={href} {...props} />}
     isActive={(href) => pathname === href || pathname.startsWith(`${href}/`)}
     navigate={(href) => navigate({ to: href })}
   >
     <AppShell sidebar={<Sidebar …/>}>{children}</AppShell>
     <Toaster />
   </AdminProvider>
   ```

## Theming

Colours, radius and fonts are CSS variables. Layout and behaviour are fixed.

- `setAdminTheme({ theme: "dark" })` or `<html data-theme="dark">` switches to dark.
- `data-brand="ember" | "indigo" | "forest"` picks a brand preset. Ember is the default.
- For an own brand, set `--color-accent`, `--color-accent-fg` and `--color-accent-soft`.

## Example

`apps/admin-playground` builds an Acme shop admin and a Rehviekspress admin from the package. Run `pnpm install` in `packages/admin-ui` and in `apps/admin-playground`, then `pnpm dev` in the playground and open http://localhost:5320.

The design source is `docs/design/admin-ui/admin-ui.figcraft`.
