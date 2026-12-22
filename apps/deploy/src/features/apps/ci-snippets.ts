import type { GitProvider, SourceMode } from "~/features/apps/apps";
import type { BuildSettings } from "~/features/apps/host-protocol";

// Copyable CI files for "your own CI" mode: build, push to a registry, then call Soroi Deploy's
// deploy hook with a token. Tokens go into CI secrets, never the file.
// "app": the app's own deploy token. "workspace": a workspace CI token, and the body names the app.
export type CiTokenKind = "app" | "workspace";
// "own": the CI's own registry (ghcr.io for GitHub, the project registry for GitLab).
export type CiRegistry = "own" | "dockerhub";

export interface CiSnippet {
  provider: GitProvider;
  registry: CiRegistry;
  token: CiTokenKind;
  title: string;
  path: string;
  content: string;
  // Values the user adds in the CI settings. A variable is not secret, e.g. a username.
  secrets: {
    name: string;
    description: string;
    kind: "secret" | "variable";
  }[];
  notes: string[];
}

const TOKEN_SECRETS: Record<CiTokenKind, string> = {
  app: "SOROI_DEPLOY_TOKEN",
  workspace: "SOROI_WORKSPACE_TOKEN",
};

function yamlString(value: string) {
  return JSON.stringify(value);
}

function shellWord(value: string) {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

// The build context and Dockerfile, relative to the repository root. The server build reads the
// Dockerfile path relative to the root directory, so the CI build does too.
export function ciBuildPaths(
  build: Pick<BuildSettings, "rootDirectory" | "dockerfilePath">,
) {
  const root = build.rootDirectory
    .trim()
    .replace(/^(\.\/)+/, "")
    .replace(/\/+$/, "");
  const context = root === "" || root === "." ? "." : root;
  const file =
    build.dockerfilePath.trim().replace(/^(\.\/)+/, "") || "Dockerfile";
  return { context, file: context === "." ? file : `${context}/${file}` };
}

export function ciSnippets(
  app: {
    name: string;
    slug: string;
    branch: string | null;
    gitProvider: GitProvider | null;
    sourceMode?: SourceMode;
    build: Pick<BuildSettings, "mode" | "rootDirectory" | "dockerfilePath">;
  },
  baseUrl: string,
  token: CiTokenKind = "app",
  registry: CiRegistry = "own",
): CiSnippet[] {
  const branch = app.branch ?? "main";
  const hook = `${baseUrl}/api/deploy`;
  const paths = ciBuildPaths(app.build);
  const secretName = TOKEN_SECRETS[token];
  const dockerHub = registry === "dockerhub";
  const tokenSecret = {
    name: secretName,
    kind: "secret" as const,
    description:
      token === "app"
        ? `The deploy token of app "${app.name}". Soroi Deploy shows it once when you create it.`
        : `A workspace CI token whose apps include "${app.name}". One token serves every app it lists, so add it once, e.g. as an organization secret. Create it in Settings; Soroi Deploy shows it once.`,
  };
  const hubSecrets = [
    {
      name: "DOCKERHUB_USERNAME",
      kind: "variable" as const,
      description:
        "Your Docker Hub username or organization. The image goes there.",
    },
    {
      name: "DOCKERHUB_TOKEN",
      kind: "secret" as const,
      description:
        "A Docker Hub personal access token with Read & Write access.",
    },
  ];
  const secrets = dockerHub ? [tokenSecret, ...hubSecrets] : [tokenSecret];
  // A workspace token needs the app in the body. Both send the same image fields.
  const appArg = token === "app" ? "" : ` --arg app ${shellWord(app.slug)}`;
  const appField = token === "app" ? "" : "app: $app, ";
  const buildNote =
    app.build.mode === "railpack"
      ? `The workflow builds ${paths.file}. Soroi Deploy builds this app without a Dockerfile, so add one there first.`
      : app.sourceMode === "image"
        ? `The workflow builds ${paths.file} with ${paths.context === "." ? "the repository root" : paths.context} as the build context, like Soroi Deploy's build on the server did. Change both in the file.`
        : `The workflow builds ${paths.file} with ${paths.context === "." ? "the repository root" : paths.context} as the build context, like Soroi Deploy does. Change both in the app's build settings or in the file.`;
  const hubNote = `The image goes to docker.io/<DOCKERHUB_USERNAME>/${app.slug}, tagged with the commit SHA.`;

  // GitHub hides step outputs that contain a secret, so the Docker Hub username is a variable.
  const githubLogin = dockerHub
    ? `      - uses: docker/login-action@v4
        with:
          username: \${{ vars.DOCKERHUB_USERNAME }}
          password: \${{ secrets.DOCKERHUB_TOKEN }}
      - id: image
        run: echo "ref=docker.io/\${{ vars.DOCKERHUB_USERNAME }}/${app.slug}:\${GITHUB_SHA}" >> "$GITHUB_OUTPUT"`
    : `      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - id: image
        run: echo "ref=ghcr.io/\${GITHUB_REPOSITORY_OWNER,,}/${app.slug}:\${GITHUB_SHA}" >> "$GITHUB_OUTPUT"`;
  const gitlabImage = dockerHub
    ? `docker.io/$DOCKERHUB_USERNAME/${app.slug}:$CI_COMMIT_SHA`
    : "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA";
  const gitlabLogin = dockerHub
    ? `echo "$DOCKERHUB_TOKEN" | docker login -u "$DOCKERHUB_USERNAME" --password-stdin`
    : `echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"`;

  const snippets: CiSnippet[] = [
    {
      provider: "github",
      registry,
      token,
      title: "GitHub Actions",
      path: ".github/workflows/soroi-deploy.yml",
      secrets,
      notes: [
        buildNote,
        dockerHub
          ? `${hubNote} Add DOCKERHUB_USERNAME under Variables, not Secrets.`
          : `The image goes to ghcr.io/<owner>/${app.slug}, tagged with the commit SHA. GitHub's own token pushes it, so no extra secret is needed.`,
      ],
      content: `name: Soroi Deploy
on:
  push:
    branches: [${yamlString(branch)}]
permissions:
  contents: read${dockerHub ? "" : "\n  packages: write"}
# A newer push cancels an older run, so an old image never deploys after a new one.
concurrency:
  group: soroi-deploy-${app.slug}
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
${githubLogin}
      - uses: docker/build-push-action@v7
        with:
          context: ${yamlString(paths.context)}
          file: ${yamlString(paths.file)}
          push: true
          tags: \${{ steps.image.outputs.ref }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - name: Deploy with Soroi Deploy
        env:
          IMAGE: \${{ steps.image.outputs.ref }}
          MESSAGE: \${{ github.event.head_commit.message }}
          ${secretName}: \${{ secrets.${secretName} }}
        run: |
          jq -n${appArg} --arg image "$IMAGE" --arg sha "$GITHUB_SHA" --arg msg "$MESSAGE" \\
            '{${appField}image: $image, commitSha: $sha, message: $msg}' |
          curl --fail-with-body -sS -X POST ${yamlString(hook)} \\
            -H "Authorization: Bearer $${secretName}" \\
            -H "Content-Type: application/json" --data @-
`,
    },
    {
      provider: "gitlab",
      registry,
      token,
      title: "GitLab CI",
      path: ".gitlab-ci.yml",
      secrets: secrets.map((secret) =>
        secret.kind === "secret"
          ? {
              ...secret,
              description: `${secret.description} Mark the variable masked and protected.`,
            }
          : secret,
      ),
      notes: [
        buildNote,
        dockerHub
          ? hubNote
          : "The image goes to the project's container registry, tagged with the commit SHA. GitLab's own job token pushes it.",
      ],
      content: `soroi-deploy:
  stage: deploy
  image: docker:27
  services: [docker:27-dind]
  rules:
    - if: $CI_COMMIT_BRANCH == ${yamlString(branch)}
  variables:
    IMAGE: ${gitlabImage}
  script:
    - ${gitlabLogin}
    - ${yamlString(`docker build -f ${shellWord(paths.file)} -t "$IMAGE" ${shellWord(paths.context)}`)}
    - docker push "$IMAGE"
    - apk add --no-cache curl jq
    - >
      jq -n${appArg} --arg image "$IMAGE" --arg sha "$CI_COMMIT_SHA" --arg msg "$CI_COMMIT_TITLE"
      '{${appField}image: $image, commitSha: $sha, message: $msg}' |
      curl --fail-with-body -sS -X POST ${yamlString(hook)}
      -H "Authorization: Bearer $${secretName}"
      -H "Content-Type: application/json" --data @-
`,
    },
  ];
  // The app's own provider first.
  return app.gitProvider === "gitlab" ? snippets.reverse() : snippets;
}
