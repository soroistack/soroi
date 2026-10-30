import { ClaudeSection } from "~/features/landing/components/ClaudeSection";
import { DensitySection } from "~/features/landing/components/DensitySection";
import { FaqSection } from "~/features/landing/components/FaqSection";
import { HowItWorks } from "~/features/landing/components/HowItWorks";
import { IncludedSection } from "~/features/landing/components/IncludedSection";
import { LandingFooter } from "~/features/landing/components/LandingFooter";
import { LandingHeader } from "~/features/landing/components/LandingHeader";
import { LocationsSection } from "~/features/landing/components/LocationsSection";
import { PricingSection } from "~/features/landing/components/PricingSection";
import { PromptHero } from "~/features/landing/components/PromptHero";
import { Starfield } from "~/features/landing/components/Starfield";

// The public page at "/" for signed-out visitors. It needs no backend.
export function LandingPage({ prompt }: { prompt?: string }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <Starfield />
      <LandingHeader />
      <main
        id="main"
        className="mx-auto flex w-full max-w-[1200px] flex-col px-4 sm:px-8"
      >
        <PromptHero prompt={prompt} />
        <ClaudeSection />
        <DensitySection />
        <HowItWorks />
        <IncludedSection />
        <PricingSection />
        <LocationsSection />
        <FaqSection />
      </main>
      <LandingFooter />
    </div>
  );
}
