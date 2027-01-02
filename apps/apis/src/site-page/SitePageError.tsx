export function SitePageError() {
  return (
    <main className="mx-auto flex max-w-prose flex-col gap-2 px-4 py-24">
      <h1 className="font-display text-title font-medium tracking-tight">
        The docs did not load
      </h1>
      <p className="text-fg-muted">Reload the page to try again.</p>
    </main>
  );
}
