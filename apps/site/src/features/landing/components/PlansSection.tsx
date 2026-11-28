export function PlansSection() {
  return (
    <section id="plans" className="flex scroll-mt-24 flex-col gap-8">
      <div className="flex max-w-2xl flex-col gap-3">
        <h2 className="font-display text-title font-medium tracking-tight">
          Free to start
        </h2>
        <p className="text-fg-muted">
          One plan covers all apps. Prices come with the first paid plan.
        </p>
      </div>
      <div className="rounded-panel border-line bg-surface shadow-highlight grid border sm:grid-cols-2">
        <div className="flex flex-col gap-2 p-6">
          <h3 className="font-medium">Free</h3>
          <p className="text-fg-muted text-sm leading-6">
            Every app, up to set limits. Enough for side projects and to try
            each app properly.
          </p>
        </div>
        <div className="border-line flex flex-col gap-2 border-t p-6 sm:border-t-0 sm:border-l">
          <h3 className="font-medium">Subscription</h3>
          <p className="text-fg-muted text-sm leading-6">
            Bigger limits in every app at once, on one bill for the whole
            workspace.
          </p>
        </div>
      </div>
    </section>
  );
}
