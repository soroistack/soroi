import type { LandingContent } from "./landing-content";

export function LandingFeatures({ features }: { features: LandingContent["features"] }) {
  return (
    <section className="grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-16">
      <h2 className="font-display text-2xl font-medium tracking-tight">What you get</h2>
      <dl className="divide-line border-line divide-y border-y lg:col-span-2">
        {features.map(([name, text]) => (
          <div key={name} className="grid gap-1 py-4 sm:grid-cols-4 sm:gap-6">
            <dt className="font-medium">{name}</dt>
            <dd className="text-fg-muted sm:col-span-3">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
