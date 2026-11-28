import type { RemoteMember } from "~/features/linked/linked";
import type { MrState } from "~/features/merge-requests/merge-requests";
import type { Failure } from "~/features/repos/server/service";

// The provider's answer to "can this merge now". blocked and checking come with the provider's reason.
export type LinkedMergeState = "ok" | "conflict" | "blocked" | "checking";

export interface RemotePr {
  number: number;
  title: string;
  description: string;
  state: MrState;
  sourceBranch: string;
  targetBranch: string;
  author: string;
  mergedBy: string;
  headSha: string;
  // The target commit the provider compares against. The diff starts at its merge base with the head.
  baseSha: string;
  mergeSha: string;
  createdAt: number;
  updatedAt: number;
  closedAt: number | null;
  url: string;
  mergeable: { state: LinkedMergeState; message: string };
}

export interface RemoteComment {
  id: number;
  author: string;
  body: string;
  path: string;
  side: "" | "old" | "new";
  line: number;
  commitSha: string;
  createdAt: number;
}

export interface RemoteApproval {
  username: string;
  headSha: string;
  createdAt: number;
}

export interface RemoteInfo {
  path: string;
  projectId: number;
  cloneUrl: string;
  webUrl: string;
  defaultBranch: string;
  description: string;
}

export interface PrChanges {
  title?: string;
  description?: string;
  state?: "open" | "closed";
}

export interface NewPr {
  title: string;
  description: string;
  source: string;
  target: string;
}

export interface MemberInput {
  username?: string;
  id?: string;
  invitationId?: number;
  role: string;
}

export type Res<T> = { ok: true; data: T } | Failure;

// One original repository on GitHub or GitLab, seen through one account.
export interface ProviderOps {
  lookup(): Promise<Res<RemoteInfo>>;
  // The newest pull or merge requests in every state, up to 100.
  list(): Promise<Res<RemotePr[]>>;
  get(n: number): Promise<Res<RemotePr>>;
  comments(n: number): Promise<Res<RemoteComment[]>>;
  approvals(n: number): Promise<Res<RemoteApproval[]>>;
  comment(n: number, body: string): Promise<Res<null>>;
  approve(pr: RemotePr, on: boolean): Promise<Res<null>>;
  merge(
    pr: RemotePr,
    opts: { squash: boolean; deleteSource: boolean },
  ): Promise<Res<null>>;
  update(n: number, changes: PrChanges): Promise<Res<null>>;
  create(input: NewPr): Promise<Res<number>>;
  members(): Promise<Res<RemoteMember[]>>;
  setMember(input: MemberInput): Promise<Res<null>>;
  removeMember(input: { id: string; invitationId: number }): Promise<Res<null>>;
}

export const unix = (s: string | null | undefined) =>
  s ? Math.floor(Date.parse(s) / 1000) || 0 : 0;
