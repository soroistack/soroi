import { AccountSection } from "~/features/landing/components/AccountSection";
import { AppsSection } from "~/features/landing/components/AppsSection";
import { ChangesSection } from "~/features/landing/components/ChangesSection";
import { Hero } from "~/features/landing/components/Hero";
import { MoreSection } from "~/features/landing/components/MoreSection";
import { PlansSection } from "~/features/landing/components/PlansSection";
import { SecurityNote } from "~/features/landing/components/SecurityNote";
import { SiteFooter } from "~/features/landing/components/SiteFooter";
import { SiteHeader } from "~/features/landing/components/SiteHeader";
import { McpFlowSection } from "~/features/mcp-flow/components/McpFlowSection";

export function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-7xl flex-col gap-24 px-4 pb-10 sm:gap-32 sm:px-8">
        <Hero />
        <ChangesSection />
        <McpFlowSection />
        <AppsSection />
        <AccountSection />
        <MoreSection />
        <PlansSection />
        <SecurityNote />
        <SiteFooter />
      </main>
    </>
  );
}
