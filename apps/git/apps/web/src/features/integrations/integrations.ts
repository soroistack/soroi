export type Provider = "github" | "gitlab";

export const providerName = (p: Provider) =>
  p === "github" ? "GitHub" : "GitLab";

// A repository on GitHub or GitLab that the user can import.
export interface RemoteRepo {
  provider: Provider;
  fullName: string;
  description: string;
  cloneUrl: string;
  webUrl: string;
  defaultBranch: string;
  private: boolean;
}
