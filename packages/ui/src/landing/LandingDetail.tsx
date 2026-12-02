import type { LandingContent } from "./landing-content";
import type { LandingShot } from "./landing-shot";
import { LandingImage } from "./LandingImage";

export function LandingDetail({ detail, shot }: { detail: LandingContent["detail"]; shot: LandingShot }) {
  return (
    <section className="grid items-center gap-8 lg:grid-cols-3 lg:gap-16">
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-medium tracking-tight">{detail.title}</h2>
        <p className="text-fg-muted">{detail.text}</p>
      </div>
      <div className="min-w-0 lg:col-span-2">
        <LandingImage shot={shot} alt={detail.alt} />
      </div>
    </section>
  );
}
