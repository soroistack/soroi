# Building an admin page with @kaarel/admin-ui

Rules for agents that build admin pages in an app. The component list with props is in `llms.txt`.

## Page recipe

Every page has the same frame:

```tsx
<Page>
  <PageHeader breadcrumbs={…} title="Orders" description="…" actions={<Button variant="primary">New order</Button>} />
  <PageTabs … />              {/* optional: views or sub-pages */}
  <DataTable … />             {/* index page */}
  <SplitLayout aside={…}>…</SplitLayout>  {/* detail page: forms left, summary and activity right */}
</Page>
```

- The app shell (`AppShell`, `Sidebar`, `NavItem`, `NavGroup`) lives in the admin layout route, once.
- One primary button per page, last in `actions`.
- Index pages use `DataTable`. Put search, `FilterSelect` and `SegmentedControl` in its `toolbar`.
- Detail pages put fields in `Card` + `FormGrid` + `Field`, and show `UnsavedChangesBar` while the form is dirty.
- Statuses are `Badge` with a tone. Keep one status-to-tone map per entity in the app.
- Destructive actions use `ConfirmDialog` with `tone="danger"`. Results go to `toast`.

## Do not

- Do not restyle package components with colour or spacing classes. Change tokens instead.
- Do not build an own table, modal, menu or select. Ask for a package change if one is missing.
- Do not use arbitrary Tailwind sizes (`p-[14px]`). Use the scale or the package tokens (`rounded-card`, `text-code`).
- Do not put `<a>` tags in package slots by hand. Pass `href`; the provider's link component renders it.

## Data

- The package never fetches. Pass rows, options and counts in; handle callbacks in the app.
- Money is in cents. `MoneyInput` reads and writes cents.
- Server-side tables: pass `sort` + `onSortChange` and `pagination={{ page, pageSize, total, onPageChange }}`.
