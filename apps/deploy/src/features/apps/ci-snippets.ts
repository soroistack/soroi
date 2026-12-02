import type { GitProvider, SourceMode } from "~/features/apps/apps";
import type { BuildSettings } from "~/features/apps/host-protocol";

// Copyable CI files for "your own CI" mode: build, push to the provider's registry, then call
// Soroi Deploy's deploy hook with a token. The token goes into a CI secret, never the file.
// "app": the app's own deploy token. "workspace": a workspace CI token, and the body names the app.
export type CiTokenKind = "app" | "workspace";

export interface CiSnippet {
  provider: GitProvider;
  title: string;
  path: string;
  content: string;
  // CI secrets or variables the user must add.
  secrets: { name: string; description: string }[];
  // What the build needs, and what Soroi Deploy needs to pull a private image.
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
): CiSnippet[] {
  const branch = app.branch ?? "main";
  const hook = `${baseUrl}/api/deploy`;
  const paths = ciBuildPaths(app.build);
  const secretName = TOKEN_SECRETS[token];
  const tokenSecret = {
    name: secretName,
    description:
      token === "app"
        ? `The deploy token of app "${app.name}". Soroi Deploy shows it once when you create it.`
        : `A workspace CI token whose apps include "${app.name}". One token serves every app it lists, so add it once, e.g. as an organization secret. Create it in Settings; Soroi Deploy shows it once.`,
  };
  // A workspace token needs the app in the body. Both send the same image fields.
  const appArg = token === "app" ? "" : ` --arg app ${shellWord(app.slug)}`;
  const appField = token === "app" ? "" : "app: $app, ";
  const buildNote =
    app.build.mode === "railpack"
      ? `The workflow builds ${paths.file}. Soroi Deploy builds this app without a Dockerfile, so add one there first.`
      : app.sourceMode === "image"
        ? `The workflow builds ${paths.file} with ${paths.context === "." ? "the repository root" : paths.context} as the build context, like Soroi Deploy's build on the server did. Change both in the file.`
        : `The workflow builds ${paths.file} with ${paths.context === "." ? "the repository root" : paths.context} as the build context, like Soroi Deploy does. Change both in the app's build settings or in the file.`;
  const snippets: CiSnippet[] = [
    {
      provider: "github",
      title: "GitHub Actions",
      path: ".github/workflows/soroi-deploy.yml",
      secrets: [tokenSecret],
      notes: [
        buildNote,
        `The image goes to ghcr.io/<owner>/${app.slug}, tagged with the commit SHA. GitHub's own token pushes it, so no extra secret is needed.`,
        "For a private GHCR package, add registry credentials in Soroi Deploy: your GitHub username and a token with read:packages.",
      ],
      content: `name: Soroi Deploy
on:
  push:
    branches: [${yamlString(branch)}]
permissions:
  contents: read
  packages: write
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
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - id: image
        run: echo "ref=ghcr.io/\${GITHUB_REPOSITORY_OWNER,,}/${app.slug}:\${GITHUB_SHA}" >> "$GITHUB_OUTPUT"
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
      title: "GitLab CI",
      path: ".gitlab-ci.yml",
      secrets: [
        {
          ...tokenSecret,
          description: `${tokenSecret.description} Mark the variable masked and protected.`,
        },
      ],
      notes: [
        buildNote,
        "For a private project, add registry credentials in Soroi Deploy: a GitLab deploy token with read_registry (its username and token).",
      ],
      content: `soroi-deploy:
  stage: deploy
  image: docker:27
  services: [docker:27-dind]
  rules:
    - if: $CI_COMMIT_BRANCH == ${yamlString(branch)}
  variables:
    IMAGE: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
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
