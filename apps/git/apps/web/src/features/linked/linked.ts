import type { inferRouterOutputs } from "@trpc/server";
import type { Provider } from "~/features/integrations/integrations";
import type { AppRouter } from "~/platform/root-router";

// Where a merge request of a linked repo lives: a pull request on GitHub or a merge request on GitLab.
export interface External {
  provider: Provider;
  number: number;
  url: string;
}

export const externalLabel = (e: Pick<External, "provider" | "number">) =>
  e.provider === "github" ? `GitHub PR #${e.number}` : `GitLab !${e.number}`;

export const mrNoun = (provider: Provider | null) =>
  provider === "github" ? "pull request" : "merge request";

// A collaborator on GitHub or a project member on GitLab. It is an account on the provider, never a
// PlainGit user.
export interface RemoteMember {
  // The GitHub login or the GitLab user id. Changes and removals use it.
  id: string;
  username: string;
  name: string;
  role: string;
  // A GitHub invitation that the person has not accepted yet.
  pending: boolean;
  invitationId: number;
}

export interface MemberRole {
  value: string;
  label: string;
}

export const memberRoles: Record<Provider, MemberRole[]> = {
  github: [
    { value: "pull", label: "Read" },
    { value: "triage", label: "Triage" },
    { value: "push", label: "Write" },
    { value: "maintain", label: "Maintain" },
    { value: "admin", label: "Admin" },
  ],
  gitlab: [
    { value: "10", label: "Guest" },
    { value: "20", label: "Reporter" },
    { value: "30", label: "Developer" },
    { value: "40", label: "Maintainer" },
    { value: "50", label: "Owner" },
  ],
};

export const membersTitle = (provider: Provider) =>
  provider === "github" ? "Collaborators on GitHub" : "Members on GitLab";

export type MembersData = inferRouterOutputs<AppRouter>["linked"]["members"];
