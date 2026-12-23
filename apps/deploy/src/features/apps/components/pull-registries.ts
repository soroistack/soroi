import type { GitProvider } from "~/features/apps/apps";
import type { CiRegistry } from "~/features/apps/ci-snippets";

export type PullRegistryId = "ghcr" | "gitlab" | "dockerhub";

export interface PullRegistry {
  id: PullRegistryId;
  name: string;
  host: string;
  // Self-managed GitLab has its own registry host.
  hostEditable: boolean;
  userLabel: string;
  passwordLabel: string;
  howTo: string;
  link?: { href: string; label: string };
  // Docker Hub limits pulls without a login, so a login helps even for public images.
  loginAdvice: string;
}

const REGISTRIES: Record<PullRegistryId, PullRegistry> = {
  ghcr: {
    id: "ghcr",
    name: "GitHub Packages (ghcr.io)",
    host: "ghcr.io",
    hostEditable: false,
    userLabel: "GitHub username",
    passwordLabel: "GitHub token (classic)",
    howTo:
      "Not your GitHub password. Create a classic token with only the read:packages permission.",
    link: {
      href: "https://github.com/settings/tokens/new?scopes=read:packages&description=Soroi%20Deploy",
      label: "Create the token on GitHub",
    },
    loginAdvice:
      "Needed when the image is private. GitHub makes a private repository's image private too.",
  },
  gitlab: {
    id: "gitlab",
    name: "GitLab registry",
    host: "registry.gitlab.com",
    hostEditable: true,
    userLabel: "Deploy token username",
    passwordLabel: "Deploy token",
    howTo:
      "In the GitLab project: Settings > Repository > Deploy tokens. Give it only the read_registry scope. GitLab shows a username and a token.",
    loginAdvice:
      "Needed when the project is private. Its registry is private too.",
  },
  dockerhub: {
    id: "dockerhub",
    name: "Docker Hub",
    host: "docker.io",
    hostEditable: false,
    userLabel: "Docker Hub username",
    passwordLabel: "Docker Hub access token",
    howTo:
      "Create a personal access token with Read-only access. Do not use the Read & Write token from your CI.",
    link: {
      href: "https://app.docker.com/settings/personal-access-tokens",
      label: "Create the token on Docker Hub",
    },
    loginAdvice:
      "Needed when the repository is private. Add it for a public image too: Docker Hub limits pulls without a login.",
  },
};

export function pullRegistryOf(
  provider: GitProvider,
  registry: CiRegistry,
): PullRegistry {
  if (registry === "dockerhub") return REGISTRIES.dockerhub;
  return provider === "gitlab" ? REGISTRIES.gitlab : REGISTRIES.ghcr;
}

// The registry the saved login points at, to preselect the matching CI setup.
export function initialCiChoice(app: {
  gitProvider: GitProvider | null;
  registry: { host: string | null };
}): { provider: GitProvider; registry: CiRegistry } {
  const host = app.registry.host;
  const provider =
    app.gitProvider ?? (host?.includes("gitlab") ? "gitlab" : "github");
  return { provider, registry: host === "docker.io" ? "dockerhub" : "own" };
}
