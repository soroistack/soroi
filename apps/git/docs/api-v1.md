# API v1

The `pgit` CLI uses this API. Send an access token from Settings, Access tokens: `Authorization: Bearer pgt_...`. Bodies are JSON. Errors are `{"error": "message"}` with a 4xx or 5xx status. A private repo you cannot read gives `404`, the same as a missing one.

## User

`GET /api/v1/user` returns `{ "username": "kaarel", "isAdmin": true }`.

`GET /api/v1/user/integrations` lists your connected GitHub and GitLab accounts: `[{ "id": 3, "provider": "github", "baseUrl": "https://github.com", "login": "octo", "createdAt": 1795430000 }]`. `POST /api/v1/user/integrations` with `{ "provider": "gitlab", "baseUrl": "https://gitlab.example.com", "token": "glpat-..." }` connects one, like Settings, Integrations: the provider checks the token first, and connecting the same server again replaces it. `baseUrl` is only for GitLab and defaults to gitlab.com. Tokens are never sent back.

`POST /api/v1/user/keys` with `{ "name": "laptop", "publicKey": "ssh-ed25519 AAAA... you@laptop" }` adds an SSH key for git over SSH. It returns `{ "id", "name", "fingerprint", "keyType", "createdAt" }`. A key that is not valid gives `400`, a key that another account uses gives `409`. `name` defaults to the key comment.

## Repositories

A repo object:

```json
{
  "namespace": "kaarel", "name": "shop", "fullName": "kaarel/shop", "description": "...",
  "isPrivate": true, "defaultBranch": "main", "webUrl": "https://git.example.com/kaarel/shop",
  "cloneHttp": "https://git.example.com/kaarel/shop.git", "cloneSsh": "ssh://git@git.example.com:2222/kaarel/shop.git"
}
```

A linked repo also has `"linked": { "provider": "github", "path": "acme/shop", "webUrl": "https://github.com/acme/shop" }`.

- `GET /api/v1/repos` lists the repos you own or work on. `?workspace=sunly` keeps only one workspace.
- `POST /api/v1/repos` with `{ "namespace": "sunly", "name": "api", "description": "", "isPrivate": true }` creates one. `namespace` is optional and defaults to you. `isPrivate` defaults to `true`. Returns the repo.
- `GET /api/v1/repos/{ns}/{name}` returns one repo.
- `GET /api/v1/repos/{ns}/{name}/contents/{path}?ref=main` returns the file as `text/plain`. `ref` defaults to the default branch.
- `PUT /api/v1/repos/{ns}/{name}/collaborators` with `{ "username": "mari", "role": "write" }` adds a collaborator or changes their role. `role` is `read` (clone), `write` (push, merge) or `admin` (settings). Repo admins only.
- `POST /api/v1/repos/import` with `{ "url": "https://github.com/owner/repo.git", "token": "", "mirror": false, "namespace": "sunly", "name": "repo", "description": "", "isPrivate": true }` makes a repo with every branch and tag of the source and returns the repo. Only `https` URLs work. `name` defaults to the last part of the URL, `token` is for a private source and is sent as a header, never stored in the repo's git config. A failed fetch gives `400` and leaves no repo. With `mirror`, the repo fetches from the source every `--mirror-interval`, refuses pushes, and sends push webhooks for new commits, but starts no pipelines. `integrationId` uses the token of a connected GitHub or GitLab account instead; the URL must be on that account's host.
- `POST /api/v1/repos/import` with `{ "url": "https://github.com/acme/shop.git", "integrationId": 3, "link": true, "name": "shop" }` links the repo instead of copying it: the code stays on GitHub or GitLab. PlainGit looks the repo up with that account, copies every branch and tag, fetches again before git reads when its copy is older than 15 seconds, and forwards every push to the original before it takes it. The integration must be your own (else `404`) and the URL on its host (else `400`).
- `POST /api/v1/repos/{ns}/{name}/sync` fetches a mirror or a linked repo from its source now and returns `{ "changed": 2 }`, the number of changed refs. It needs write access.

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
- `PATCH /api/v1/repos/{ns}/{name}/merge_requests/{number}` with any of `{ "title", "description", "state": "closed" }` edits, closes or reopens (`"state": "open"`) it and returns it. The author and users with write access can do this. A merged merge request cannot change state, and reopening gives `409` when another open merge request has the same branches.

### Linked repos

The merge requests of a linked repo are the original's pull requests (GitHub) or merge requests (GitLab). The same endpoints and MCP tools work on them, with the same JSON plus `"external": { "provider": "github", "number": 12, "url": "https://github.com/acme/shop/pull/12" }`. `number` is the provider's number, `author` and `mergedBy` are provider usernames, and `mergeable` can also be `blocked` (the provider requires a review, a passing pipeline or the like) or `checking` (the provider has not worked it out yet). Each call goes to the provider with your own connected account for that server, or else the account that linked the repo, so the provider's permissions apply on top of PlainGit's. A refusal comes back with the provider's words, like `409 {"error": "GitHub: Pull Request is not mergeable"}`. Line comments (`path`) come back from GET but cannot be posted, and no merge_request webhooks are sent for them; the provider sends its own.

## Webhooks

- `POST /api/v1/repos/{ns}/{name}/webhooks` with `{ "url": "https://ci.example.com/hook", "secret": "s3cret", "events": ["push", "merge_request"] }` adds a webhook and returns `{ "id": 1 }`. Repo admins only.
- `POST /api/v1/repos/{ns}/{name}/webhooks/{id}/ping` sends a `ping` event to it now.

A delivery is a JSON POST with the event name in `X-PlainGit-Event`. With a secret, `X-Hub-Signature-256` is `sha256=` and the hex HMAC-SHA256 of the body. A `push` has `ref`, `before`, `after`, `created`, `deleted`, `commits`, `repository` and `pusher`. A `merge_request` has `action` (`opened`, `updated`, `closed`, `reopened` or `merged`), `merge_request`, `repository` and `sender`.

## Commit statuses

`POST /api/v1/repos/{ns}/{name}/statuses/{sha}` with `{ "state": "success", "context": "ci/test", "description": "...", "target_url": "https://..." }` reports a CI result for a full commit SHA. It needs write access. `state` is `pending`, `success`, `failure` or `error`, and one result is kept per `context`. `GET` on the same URL returns `{ "state": "success", "statuses": [...] }`, where `state` combines them: any failure or error, else any pending, else success. Pipelines report their jobs here as `ci/<job>`.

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

- `GET /api/v1/workspaces` lists your personal workspace first, then the team workspaces you belong to: `[{ "slug": "kaarel", "name": "kaarel", "role": "owner", "personal": true }, { "slug": "sunly", "name": "Sunly", "role": "member" }]`. `?workspace=sunly` keeps only that one.
- `POST /api/v1/workspaces` with `{ "slug": "sunly", "name": "Sunly" }` creates a team workspace. You become its owner.
- `PUT /api/v1/workspaces/{slug}/members` with `{ "username": "mari", "role": "member" }` adds a member or changes their role (`member` or `owner`). Owners only. A workspace always keeps an owner, so the last owner cannot step down.

## Runners

- `GET /api/v1/runners/registration_token` returns `{ "token": "pgrt_..." }`, your registration token for `pgit runner register`. See [runner-protocol.md](runner-protocol.md).
- `PUT /api/v1/runners/{id}/projects` with `{ "scope": "selected", "repos": ["sunly/api"] }` sets what a runner builds: `all` projects you own, the `selected` ones, or `instance` for every project (admins only, else `403`). The runner's owner or an admin can do this; for others the runner is `404`. Every repo must be one you can push to, else `400`.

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
