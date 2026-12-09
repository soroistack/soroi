import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { GitConnectButtons } from "~/features/apps/components/GitConnectButtons";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Combobox } from "~/ui/Combobox";
import { Field } from "~/ui/Field";
import { Select } from "~/ui/Select";
import { Skeleton } from "~/ui/Skeleton";

export interface RepoChoice {
  connectionId: string;
  repo: string;
  branch: string;
}

const NAMES = { github: "GitHub", gitlab: "GitLab" } as const;

interface RepoPickerProps {
  value: RepoChoice;
  onChange: (next: RepoChoice) => void;
  error?: string;
}

// Connection, then repo, then branch. The repo's default branch is picked for the person.
export function RepoPicker({ value, onChange, error }: RepoPickerProps) {
  const t = useT();
  const trpc = useTRPC();
  const { data: list } = useSuspenseQuery(
    trpc.apps.git.connections.queryOptions(),
  );
  // The first connection is the default, so the person sees repos at once. Picking a repo
  // stores it in the form.
  const connectionId =
    value.connectionId !== "" ? value.connectionId : (list[0]?.id ?? "");
  // client-query: repos and branches come from GitHub or GitLab for the account the person
  // picks. The selects keep their size while they load.
  const repos = useQuery({
    ...trpc.apps.git.repos.queryOptions({ connectionId }),
    enabled: connectionId !== "",
  });
  const branches = useQuery({
    ...trpc.apps.git.branches.queryOptions({ connectionId, repo: value.repo }),
    enabled: connectionId !== "" && value.repo !== "",
  });

  const defaultBranch = branches.data?.defaultBranch ?? null;

  if (list.length === 0) {
    return (
      <div className="border-line bg-raised/30 rounded-control flex flex-col gap-3 border border-dashed p-4">
        <p className="text-fg-muted text-sm">
          {t("apps.repoPicker.connectGithubOrGitlab")}
        </p>
        <GitConnectButtons size="sm" />
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
      <Field label={t("apps.repoPicker.account")}>
        <Select
          value={connectionId}
          onValueChange={(next) =>
            onChange({ connectionId: next, repo: "", branch: "" })
          }
          items={list.map((entry) => ({
            value: entry.id,
            label: entry.accountLogin,
            detail: NAMES[entry.provider],
          }))}
        />
      </Field>
      <Field
        label={t("apps.repoPicker.repository")}
        error={error ?? (repos.isError ? repos.error.message : undefined)}
      >
        {repos.isPending ? (
          <Skeleton className="h-10" />
        ) : (
          <Combobox
            value={value.repo || null}
            placeholder={
              (repos.data ?? []).length === 0
                ? t("apps.repoPicker.noReposSharedWith")
                : t("apps.repoPicker.searchRepos")
            }
            emptyText={t("apps.repoPicker.noRepoMatches")}
            onValueChange={(repo) =>
              onChange({
                connectionId,
                repo,
                // The repo list knows each default branch, so the form is complete at once.
                branch:
                  repos.data?.find((entry) => entry.fullName === repo)
                    ?.defaultBranch ?? "",
              })
            }
            items={(repos.data ?? []).map((repo) => ({
              value: repo.fullName,
              label: repo.fullName,
              detail: repo.private ? "private" : undefined,
            }))}
          />
        )}
      </Field>
      <Field
        label={t("apps.repoPicker.branch")}
        hint={t("apps.repoPicker.everyPushToIt")}
      >
        {value.repo && branches.isPending ? (
          <Skeleton className="h-10" />
        ) : (
          <Combobox
            value={value.branch || null}
            disabled={!value.repo}
            placeholder={
              value.repo
                ? t("apps.repoPicker.searchBranches")
                : t("apps.repoPicker.pickARepoFirst")
            }
            emptyText={t("apps.repoPicker.noBranchMatches")}
            onValueChange={(branch) =>
              onChange({ connectionId, repo: value.repo, branch })
            }
            items={(branches.data?.branches ?? []).map((branch) => ({
              value: branch,
              label: branch,
              detail: branch === defaultBranch ? "default" : undefined,
            }))}
          />
        )}
      </Field>
    </div>
  );
}
