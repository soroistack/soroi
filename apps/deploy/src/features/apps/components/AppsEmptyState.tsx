import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { buttonVariants } from "~/ui/button-variants";
import { GlassPanel } from "~/ui/GlassPanel";

const STEPS = [
  {
    title: "Connect GitHub or GitLab",
    text: "Soroi Deploy sees the repos you allow. Your repo stays as it is.",
  },
  {
    title: "Pick a repo and a server",
    text: "Many small apps share one server. Soroi Deploy builds from your Dockerfile, or detects Node, PHP, Python, Go or static files.",
  },
  {
    title: "Push to deploy",
    text: "Every push to the branch goes live with HTTPS. Roll back to any earlier deploy in one click.",
  },
] as const;

export function AppsEmptyState() {
  return (
    <GlassPanel
      brackets
      className="flex flex-col gap-8 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex max-w-md flex-col gap-4">
        <h2 className="font-display text-fg text-[1.625rem] leading-tight font-medium tracking-tight">
          Put your first app online
        </h2>
        <p className="text-fg-muted text-[0.9375rem]">
          Bring the apps you built. Soroi Deploy runs them on your own server,
          with the price of the server and nothing per app.
        </p>
        <div>
          <ManagersOnly note="An owner or admin of the workspace adds the first app.">
            <Link
              to="/apps/new"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              <Plus />
              New app
            </Link>
          </ManagersOnly>
        </div>
      </div>
      <ol className="flex max-w-lg flex-col gap-5">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span className="border-line-strong text-fg-muted grid size-8 shrink-0 place-items-center rounded-full border font-mono text-sm">
              {index + 1}
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-fg text-sm font-medium">{step.title}</span>
              <span className="text-fg-muted text-[0.8125rem]">
                {step.text}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </GlassPanel>
  );
}
