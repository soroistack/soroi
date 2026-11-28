import { readyApps, soonApps } from "~/features/catalog/apps";
import { AppCard } from "~/features/landing/components/AppCard";

export function AppsSection() {
  return (
    <section id="apps" className="flex scroll-mt-24 flex-col gap-8">
      <div className="flex max-w-2xl flex-col gap-3">
        <h2 className="font-display text-title font-medium tracking-tight">
          The apps
        </h2>
        <p className="text-fg-muted">
          Each app does one job and stays small. Use one, or all of them with
          the same account.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {readyApps.map((app, index) => (
          <AppCard
            key={app.id}
            app={app}
            className={index < 2 ? "lg:col-span-3" : "lg:col-span-2"}
          />
        ))}
      </div>
      <h3 className="text-fg-muted mt-4 font-medium">Coming soon</h3>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {soonApps.map((app) => (
          <AppCard key={app.id} app={app} />
        ))}
      </div>
    </section>
  );
}
