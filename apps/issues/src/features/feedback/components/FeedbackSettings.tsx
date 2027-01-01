import type { Team } from "~/features/issues/use-board-data";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { FeedbackExample } from "~/features/feedback/components/FeedbackExample";
import { SettingsSection } from "~/features/workspaces/components/SettingsSection";
import { useTRPC } from "~/platform/trpc-client";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { Select } from "~/ui/Select";

export function FeedbackSettings({ teams }: { teams: Team[] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: projects } = useSuspenseQuery(
    trpc.feedback.projects.queryOptions(),
  );
  const setTeam = useMutation(
    trpc.feedback.setTeam.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: trpc.feedback.pathKey() }),
    }),
  );

  return (
    <SettingsSection
      title="Feedback"
      description="Bug reports and ideas that users send from your apps land in the Triage status. Pick the team that gets them for each project."
    >
      {projects.length === 0 ? (
        <p className="text-fg-muted text-sm">
          No projects yet. A project is an SDK key with Errors or Issues.
        </p>
      ) : (
        <ul className={`${panel} py-1`}>
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex items-center justify-between gap-3 px-4 py-1.5"
            >
              <span className="min-w-0 truncate text-sm">{project.name}</span>
              <Select
                value={
                  (setTeam.isPending &&
                  setTeam.variables.projectId === project.id
                    ? setTeam.variables.teamId
                    : project.teamId) ?? ""
                }
                onChange={(e) =>
                  setTeam.mutate({
                    projectId: project.id,
                    teamId: e.target.value || null,
                  })
                }
                aria-label={`Team for ${project.name}`}
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.key} · {team.name}
                  </option>
                ))}
                <option value="">No feedback</option>
              </Select>
            </li>
          ))}
        </ul>
      )}
      <FormError message={setTeam.error?.message ?? ""} />
      <FeedbackExample />
    </SettingsSection>
  );
}
