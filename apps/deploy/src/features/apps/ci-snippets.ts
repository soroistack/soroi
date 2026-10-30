// Copyable CI files for "your own CI" mode: build, push to the provider's registry, then call
// Orbit's deploy hook with the app's deploy token. The token goes into a CI secret, never the file.

export interface CiSnippet {
  provider: "github" | "gitlab";
  title: string;
  path: string;
  content: string;
  // CI secrets or variables the user must add.
  secrets: { name: string; description: string }[];
  // What Orbit needs to pull a private image.
  registryNote: string;
}

const TOKEN_SECRET = "ORBIT_DEPLOY_TOKEN";

function yamlString(value: string) {
  return JSON.stringify(value);
}

export function ciSnippets(
  app: { name: string; branch: string | null },
  baseUrl: string,
): CiSnippet[] {
  const branch = app.branch ?? "main";
  const hook = `${baseUrl}/api/deploy`;
  const tokenSecret = {
    name: TOKEN_SECRET,
    description: `The deploy token of app "${app.name}". Orbit shows it once when you create it.`,
  };
  return [
    {
      provider: "github",
      title: "GitHub Actions",
      path: ".github/workflows/orbit-deploy.yml",
      secrets: [tokenSecret],
      registryNote:
        "For a private GHCR package, add registry credentials in Orbit: your GitHub username and a token with read:packages.",
      content: `name: Deploy to Orbit
on:
  push:
    branches: [${yamlString(branch)}]
permissions:
  contents: read
  packages: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - id: image
        run: echo "ref=ghcr.io/\${GITHUB_REPOSITORY,,}:\${GITHUB_SHA}" >> "$GITHUB_OUTPUT"
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: true
          tags: \${{ steps.image.outputs.ref }}
      - name: Deploy with Orbit
        env:
          IMAGE: \${{ steps.image.outputs.ref }}
          MESSAGE: \${{ github.event.head_commit.message }}
          ORBIT_DEPLOY_TOKEN: \${{ secrets.${TOKEN_SECRET} }}
        run: |
          jq -n --arg image "$IMAGE" --arg sha "$GITHUB_SHA" --arg msg "$MESSAGE" \\
            '{image: $image, commitSha: $sha, message: $msg}' |
          curl --fail-with-body -sS -X POST ${yamlString(hook)} \\
            -H "Authorization: Bearer $ORBIT_DEPLOY_TOKEN" \\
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
      registryNote:
        "For a private project, add registry credentials in Orbit: a GitLab deploy token with read_registry (its username and token).",
      content: `orbit-deploy:
  stage: deploy
  image: docker:27
  services: [docker:27-dind]
  rules:
    - if: $CI_COMMIT_BRANCH == ${yamlString(branch)}
  variables:
    IMAGE: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
    - docker build -t "$IMAGE" .
    - docker push "$IMAGE"
    - apk add --no-cache curl jq
    - >
      jq -n --arg image "$IMAGE" --arg sha "$CI_COMMIT_SHA" --arg msg "$CI_COMMIT_TITLE"
      '{image: $image, commitSha: $sha, message: $msg}' |
      curl --fail-with-body -sS -X POST ${yamlString(hook)}
      -H "Authorization: Bearer $${TOKEN_SECRET}"
      -H "Content-Type: application/json" --data @-
`,
    },
  ];
}
