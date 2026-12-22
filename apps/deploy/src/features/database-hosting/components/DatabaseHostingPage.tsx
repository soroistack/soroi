import type { PlanPrices } from "~/features/database-hosting/plan-prices";
import { buttonVariants, LandingFooter, LandingHeader } from "@soroi/ui";
import {
  accountLoginUrl,
  accountSignupUrl,
  accountUrl,
} from "~/features/accounts/accounts";
import { formatCents } from "~/features/billing/format-money";
import { AgentSetup } from "~/features/database-hosting/components/AgentSetup";
import { ConnectionAnatomy } from "~/features/database-hosting/components/ConnectionAnatomy";
import { IncludedList } from "~/features/database-hosting/components/IncludedList";
import { PageSection } from "~/features/database-hosting/components/PageSection";
import { PlanTable } from "~/features/database-hosting/components/PlanTable";
import { StartSteps } from "~/features/database-hosting/components/StartSteps";
import { databaseHostingText } from "~/features/database-hosting/database-hosting-text";
import { databasePlans } from "~/features/database-hosting/database-plans";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Sign-up goes straight on to the create form.
const CREATE_PATH = "/databases/new";

export function DatabaseHostingPage({ prices }: { prices: PlanPrices }) {
  const text = databaseHostingText;
  const plans = databasePlans(prices);
  const createHref = accountSignupUrl(CREATE_PATH);
  const signInHref = accountLoginUrl("/databases");
  const smallest = plans[0]?.monthlyCents ?? null;
  const createButton = buttonVariants({
    variant: "primary",
    className: "h-11 px-5 text-base",
  });

  return (
    <>
      <LandingHeader
        app="deploy"
        domain={SOROI_DOMAIN}
        signInHref={signInHref}
      />
      <main className="mx-auto flex max-w-7xl flex-col gap-24 px-4 pb-10 sm:gap-32 sm:px-8">
        <section className="flex flex-col gap-10 pt-10 sm:gap-14 sm:pt-20">
          <div className="flex max-w-3xl flex-col items-start gap-6">
            <h1 className="font-display text-4xl leading-tight font-medium tracking-tight sm:text-6xl">
              {text.hero.title}
            </h1>
            <p className="text-fg-muted max-w-2xl text-lg leading-8">
              {text.hero.lead}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a href={createHref} className={createButton}>
                {text.hero.create}
              </a>
              <a
                href="#agent"
                className={buttonVariants({
                  variant: "ghost",
                  className: "h-11 px-4 text-base",
                })}
              >
                {text.hero.agent}
              </a>
            </div>
            <p className="text-fg-subtle text-sm">{text.hero.invited}</p>
          </div>
          <ConnectionAnatomy />
        </section>

        <PageSection title={text.engines.title}>
          <p className="text-fg-muted max-w-2xl text-lg leading-8">
            {text.engines.text}
          </p>
        </PageSection>

        <PageSection title={text.plans.title}>
          <div className="flex flex-col gap-6">
            <p className="text-fg-muted max-w-2xl">{text.plans.text}</p>
            <PlanTable plans={plans} location={prices?.location ?? null} />
          </div>
        </PageSection>

        <PageSection title={text.included.title}>
          <IncludedList />
        </PageSection>

        <StartSteps />

        <AgentSetup
          mcpCommand={`claude mcp add --transport http --scope user soroi ${accountUrl("/mcp")}`}
        />

        <section className="bg-surface-solid rounded-panel flex flex-col items-start gap-6 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex max-w-2xl flex-col gap-3">
            <h2 className="font-display text-2xl font-medium tracking-tight">
              {text.closing.title}
            </h2>
            <p className="text-fg-muted">
              {smallest === null
                ? text.closing.unpriced
                : text.closing.priced(formatCents(smallest))}
            </p>
          </div>
          <a href={createHref} className={createButton}>
            {text.hero.create}
          </a>
        </section>

        <LandingFooter
          app="deploy"
          domain={SOROI_DOMAIN}
          signInHref={signInHref}
        />
      </main>
    </>
  );
}
