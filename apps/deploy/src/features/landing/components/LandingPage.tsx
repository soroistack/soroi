import { DensitySection } from "~/features/landing/components/DensitySection";
import { DokkrHero } from "~/features/landing/components/DokkrHero";
import { FaqSection } from "~/features/landing/components/FaqSection";
import { HowItWorks } from "~/features/landing/components/HowItWorks";
import { IncludedSection } from "~/features/landing/components/IncludedSection";
import { LandingFooter } from "~/features/landing/components/LandingFooter";
import { LandingHeader } from "~/features/landing/components/LandingHeader";
import { Starfield } from "~/features/landing/components/Starfield";

// The public page at "/" for signed-out visitors. It needs no backend.
export function LandingPage() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <Starfield />
      <LandingHeader />
      <main
        id="main"
        className="mx-auto flex w-full max-w-[1200px] flex-col px-4 sm:px-8"
      >
        <DokkrHero />
        <HowItWorks />
        <DensitySection />
        <IncludedSection />
        <FaqSection />
      </main>
      <LandingFooter />
    </div>
  );
}
