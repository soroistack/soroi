import type { WorkspaceRef } from "~/features/accounts/accounts";
import type { Tone } from "~/features/workspaces/workspaces";
import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { shellQuery } from "~/features/accounts/session";
import { FeedbackSettings } from "~/features/feedback/components/FeedbackSettings";
import { GitSettings } from "~/features/git/components/GitSettings";
import { LabelChip } from "~/features/issues/components/LabelChip";
import { SettingsSection } from "~/features/workspaces/components/SettingsSection";
import { StatusSettings } from "~/features/workspaces/components/StatusSettings";
import {
  canManage,
  teamKeyFromName,
  toneNames,
} from "~/features/workspaces/workspaces";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonClasses } from "~/ui/button-classes";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";
import { panel } from "~/ui/panel";
import { Select } from "~/ui/Select";
import { TextInput } from "~/ui/TextInput";

export function SettingsPage({ workspace }: { workspace: WorkspaceRef }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { data: overview } = useSuspenseQuery(
    trpc.workspaces.overview.queryOptions(),
  );
  const manage = canManage(workspace.role);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.workspaces.pathKey() }),
      queryClient.invalidateQueries({ queryKey: shellQuery.queryKey }),
      router.invalidate(),
    ]);
  const opts = { onSuccess: refresh };

  const createTeam = useMutation(
    trpc.workspaces.createTeam.mutationOptions(opts),
  );
  const createLabel = useMutation(
    trpc.workspaces.createLabel.mutationOptions(opts),
  );
  const deleteLabel = useMutation(
    trpc.workspaces.deleteLabel.mutationOptions(opts),
  );

  const [teamName, setTeamName] = useState("");
  const [teamKey, setTeamKey] = useState("");
  const [labelName, setLabelName] = useState("");
  const [labelTone, setLabelTone] = useState<Tone>("banana");
  const [deletingLabel, setDeletingLabel] = useState<{
    id: string;
    name: string;
  } | null>(null);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 sm:px-8">
      <h1 className="font-display text-title font-medium tracking-tight">
        Settings
      </h1>

      <SettingsSection
        title="Workspace and people"
        description="The workspace name, its people, invites and roles are the same in every Soroi app."
      >
        <a
          href={accountUrl("/people")}
          className={`${buttonClasses("secondary", "md")} self-start`}
        >
          Manage in Soroi Account
        </a>
      </SettingsSection>

      {manage && (
        <SettingsSection
          title="Import"
          description="Bring issues from Linear or Jira with a CSV file."
        >
          <Link
            to="/import"
            className={`${buttonClasses("secondary", "md")} self-start`}
          >
            Import issues
          </Link>
        </SettingsSection>
      )}

      <SettingsSection
        title="Teams"
        description="Each team has a key. Issue ids start with it, like WEB-12."
      >
        <ul className={`${panel} py-1`}>
          {overview.teams.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3">
              <span className="rounded-chip bg-raised min-w-12 px-1.5 py-0.5 text-center font-mono text-xs">
                {t.key}
              </span>
              <span className="text-sm">{t.name}</span>
            </li>
          ))}
        </ul>
        {manage && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_6rem_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              createTeam.mutate(
                { name: teamName, key: teamKey || teamKeyFromName(teamName) },
                {
                  onSuccess: () => {
                    setTeamName("");
                    setTeamKey("");
                  },
                },
              );
            }}
          >
            <TextInput
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Team name"
              aria-label="Team name"

              required
            />
            <TextInput
              value={teamKey}
              onChange={(e) => setTeamKey(e.target.value.toUpperCase())}
              placeholder={teamName ? teamKeyFromName(teamName) : "KEY"}
              aria-label="Team key"
              maxLength={5}
              className="font-mono"
            />
            <Button type="submit" disabled={createTeam.isPending}>
              Add team
            </Button>
          </form>
        )}
        <FormError message={createTeam.error?.message ?? ""} />
      </SettingsSection>

      <StatusSettings
        states={overview.states}
        manage={manage}
        onChange={refresh}
      />

      <SettingsSection
        title="Labels"
        description="Anyone can add a label. Admins can remove them."
      >
        <div className="flex flex-wrap gap-2">
          {overview.labels.map((l) => (
            <span key={l.id} className="inline-flex items-center gap-1">
              <LabelChip name={l.name} tone={l.tone} />
              {manage && (
                <button
                  type="button"
                  aria-label={`Delete label ${l.name}`}
                  onClick={() => setDeletingLabel(l)}
                  className="rounded-chip text-fg-subtle hover:text-danger grid size-6 cursor-pointer place-items-center"
                >
                  <Icon name="cross" className="size-3" />
                </button>
              )}
            </span>
          ))}
        </div>
        <form
          className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            createLabel.mutate(
              { name: labelName, tone: labelTone },
              { onSuccess: () => setLabelName("") },
            );
          }}
        >
          <TextInput
            value={labelName}
            onChange={(e) => setLabelName(e.target.value)}
            placeholder="Label name"
            aria-label="Label name"

            maxLength={32}
            required
          />
          <Select
            value={labelTone}
            onChange={(e) =>
              setLabelTone(
                toneNames.find((t) => t === e.target.value) ?? "gray",
              )
            }
            aria-label="Color"
          >
            {toneNames.map((t) => (
              <option key={t} value={t}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </option>
            ))}
          </Select>
          <Button type="submit" disabled={createLabel.isPending}>
            Add label
          </Button>
        </form>
        <FormError
          message={
            createLabel.error?.message ?? deleteLabel.error?.message ?? ""
          }
        />
        {deletingLabel && (
          <ConfirmDialog
            title={`Delete the ${deletingLabel.name} label?`}
            confirmLabel="Delete label"
            onConfirm={() => deleteLabel.mutate({ id: deletingLabel.id })}
            onClose={() => setDeletingLabel(null)}
          >
            Issues lose it.
          </ConfirmDialog>
        )}
      </SettingsSection>

      {manage && <FeedbackSettings teams={overview.teams} />}

      {manage && <GitSettings />}
    </div>
  );
}
