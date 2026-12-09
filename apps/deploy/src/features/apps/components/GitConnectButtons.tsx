import { useSuspenseQuery } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";

const PROVIDER_NAMES = { github: "GitHub", gitlab: "GitLab" } as const;

interface GitConnectButtonsProps {
  // Only these providers, e.g. the ones without a connection yet.
  providers?: readonly ("github" | "gitlab")[];
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
}

// Connect buttons go to GitHub or GitLab and come back to /apps. A provider without
// its env vars shows a disabled button and says why.
export function GitConnectButtons({
  providers = ["github", "gitlab"],
  size = "md",
  variant = "secondary",
}: GitConnectButtonsProps) {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.apps.git.providers.queryOptions());

  return (
    <div className="flex flex-wrap items-center gap-2">
      {providers.map((provider) => {
        const name = PROVIDER_NAMES[provider];
        const href =
          provider === "github"
            ? data.github.installUrl
            : data.gitlab.authorizeUrl;
        const configured = data[provider].configured;
        if (!configured) {
          return (
            <span
              key={provider}
              aria-disabled="true"
              title={t("apps.gitConnectButtons.notSetUp", { name })}
              className={cn(
                buttonVariants({ variant: "secondary", size }),
                "cursor-not-allowed opacity-55",
              )}
            >
              <GitBranch />
              {t("apps.gitConnectButtons.notConfigured", { name })}
            </span>
          );
        }
        return (
          <a
            key={provider}
            href={href ?? undefined}
            aria-disabled={href ? undefined : "true"}
            className={cn(
              buttonVariants({ variant, size }),
              !href && "pointer-events-none opacity-60",
            )}
          >
            <GitBranch />
            {t("apps.gitConnectButtons.connect", { name })}
          </a>
        );
      })}
    </div>
  );
}
