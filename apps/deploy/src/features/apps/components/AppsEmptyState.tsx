import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { buttonVariants } from "~/ui/button-variants";
import { GlassPanel } from "~/ui/GlassPanel";

const STEPS = [
  {
    title: "apps.appsEmptyState.connectGithubOrGitlab",
    text: "apps.appsEmptyState.soroiDeploySeesThe",
  },
  {
    title: "apps.appsEmptyState.pickARepoAnd",
    text: "apps.appsEmptyState.manySmallAppsShare",
  },
  {
    title: "apps.appsEmptyState.pushToDeploy",
    text: "apps.appsEmptyState.everyPushToThe",
  },
] as const;

export function AppsEmptyState() {
  const t = useT();
  return (
    <GlassPanel
      brackets
      className="flex flex-col gap-8 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex max-w-md flex-col gap-4">
        <h2 className="font-display text-fg text-[1.625rem] leading-tight font-medium tracking-tight">
          {t("apps.appsEmptyState.putYourFirstApp")}
        </h2>
        <p className="text-fg-muted text-[0.9375rem]">
          {t("apps.appsEmptyState.bringTheAppsYou")}
        </p>
        <div>
          <Link
            to="/apps/new"
            className={buttonVariants({ variant: "primary", size: "lg" })}
          >
            <Plus />
            {t("apps.appsEmptyState.newApp")}
          </Link>
        </div>
      </div>
      <ol className="flex max-w-lg flex-col gap-5">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span className="border-line-strong text-fg-muted grid size-8 shrink-0 place-items-center rounded-full border font-mono text-sm">
              {index + 1}
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-fg text-sm font-medium">
                {t(step.title)}
              </span>
              <span className="text-fg-muted text-[0.8125rem]">
                {t(step.text)}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </GlassPanel>
  );
}
