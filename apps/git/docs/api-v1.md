# API v1

The `pgit` CLI and the MCP server use this API. Send an access token from Settings, Access tokens: `Authorization: Bearer pgt_...`. Bodies are JSON. Errors are `{"error": "message"}` with a 4xx or 5xx status. A private repo you cannot read gives `404`, the same as a missing one.

## User

`GET /api/v1/user` returns `{ "username": "kaarel", "isAdmin": true }`.

## Repositories

A repo object:

```json
{
  "namespace": "kaarel", "name": "shop", "fullName": "kaarel/shop", "description": "...",
  "isPrivate": true, "defaultBranch": "main", "webUrl": "https://git.example.com/kaarel/shop",
  "cloneHttp": "https://git.example.com/kaarel/shop.git", "cloneSsh": "ssh://git@git.example.com:2222/kaarel/shop.git"
}
```

- `GET /api/v1/repos` lists the repos you own or work on.
- `POST /api/v1/repos` with `{ "namespace": "sunly", "name": "api", "description": "", "isPrivate": true }` creates one. `namespace` is optional and defaults to you. Returns the repo.
- `GET /api/v1/repos/{ns}/{name}` returns one repo.
- `GET /api/v1/repos/{ns}/{name}/contents/{path}?ref=main` returns the file as `text/plain`. `ref` defaults to the default branch.

## Merge requests

A merge request object:

```json
{
  "number": 1, "title": "Add discount codes", "description": "...", "state": "open",
  "sourceBranch": "feature/discount", "targetBranch": "main", "author": "kaarel",
  "headSha": "4f1c...", "createdAt": 1795430000, "updatedAt": 1795430000,
  "webUrl": "https://git.example.com/kaarel/shop/merge_requests/1",
  "checkState": "success", "mergeable": "ok"
}
```

`state` is `open`, `merged` or `closed`. `checkState` is `""`, `pending`, `success` or `failure`. `mergeable` is set for open merge requests: `ok`, `conflict`, `merged`, `noSource` or `noTarget`.

- `GET /api/v1/repos/{ns}/{name}/merge_requests?state=open` lists them. `state` is `open` (default), `merged`, `closed` or `all`.
- `POST /api/v1/repos/{ns}/{name}/merge_requests` with `{ "title", "description", "sourceBranch", "targetBranch" }` creates one. `targetBranch` defaults to the default branch.
- `GET /api/v1/repos/{ns}/{name}/merge_requests/{number}` returns one, with `comments`: `[{ "author", "body", "path", "line", "createdAt" }]`.
- `POST /api/v1/repos/{ns}/{name}/merge_requests/{number}/merge` with `{ "deleteSource": true, "squash": false }` merges it. With `squash`, all commits become one commit on the target branch instead of a merge commit.
- `POST /api/v1/repos/{ns}/{name}/merge_requests/{number}/comments` with `{ "body": "..." }` adds a comment.

## Pipelines

A pipeline object:

```json
{
  "id": 5, "ref": "refs/heads/main", "sha": "4f1c...", "state": "running",
  "createdAt": 1795430000, "startedAt": 1795430003, "finishedAt": null,
  "webUrl": "https://git.example.com/kaarel/shop/pipelines/5",
  "jobs": [{ "id": 12, "name": "test", "stage": "test", "state": "running", "startedAt": 1795430003, "finishedAt": null }]
}
```

Pipeline `state` is `pending`, `running`, `success`, `failed` or `canceled`.

- `GET /api/v1/repos/{ns}/{name}/pipelines?ref=main` lists the last 50, newest first. `ref` is optional and may be a branch name.
- `POST /api/v1/repos/{ns}/{name}/pipelines` with `{ "ref": "main" }` runs the pipeline file of that branch now.
- `GET /api/v1/repos/{ns}/{name}/pipelines/{id}` returns one with its jobs.
- `POST /api/v1/repos/{ns}/{name}/pipelines/{id}/cancel` cancels its unfinished jobs.
- `POST /api/v1/repos/{ns}/{name}/pipelines/{id}/retry` starts a new pipeline for the same commit.
- `GET /api/v1/repos/{ns}/{name}/jobs/{id}/log?offset=0` returns the log from byte `offset` as `text/plain`. The `X-Job-State` header has the job state, so a client can follow a log until the job ends.

## Workspaces

- `GET /api/v1/workspaces` lists your personal workspace first, then the team workspaces you belong to: `[{ "slug": "kaarel", "name": "kaarel", "role": "owner", "personal": true }, { "slug": "sunly", "name": "Sunly", "role": "member" }]`.
- `POST /api/v1/workspaces` with `{ "slug": "sunly", "name": "Sunly" }` creates a team workspace. You become its owner.

## Pipeline file

The pipeline is defined in `.plaingit-ci.yml` at the root of the repo, in GitLab CI style:

```yaml
stages: [build, test, deploy]   # optional; this is the default list

variables:                      # optional, for every job
  NODE_ENV: test

default:                        # optional
  image: node:22

install:
  stage: build
  script:
    - npm ci

test:
  stage: test
  image: node:22                # overrides default.image
  variables:
    CI_SHARDS: "2"
  script:
    - npm test

deploy:
  stage: deploy
  only: [main]                  # optional: run only for these branches
  script:
    - ./deploy.sh
```

Every push to a branch or tag starts a pipeline when the file exists at that commit. Jobs in one stage run in parallel. The next stage starts when all jobs of the stage passed. A failed job marks the later stages `skipped`. Each job also shows as a check named `ci/<job>` on its commit and merge requests.
