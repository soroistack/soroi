# Runner protocol

A runner is the `pgit` binary in `pgit runner` mode. It polls the PlainGit server for jobs over HTTPS, runs them, and streams the log back. The runner only makes outbound requests, so it works behind NAT and on servers with no open ports.

All bodies are JSON unless noted. Errors are `{"error": "message"}` with a 4xx or 5xx status.

## Tokens

| Prefix | Name | Who has it | Used for |
| --- | --- | --- | --- |
| `pgrt_` | Registration token | Every user, in Settings, Runners | Registers a new runner once, owned by that user |
| `pgr_` | Runner token | One runner, saved in its config file | Asks for jobs |
| `pgj_` | Job token | One running job | Log upload, finish, and a read-only git clone of the job's repo. Dies when the job ends. |

## Owners and projects

Every user has a personal registration token in Settings, Runners, also at `GET /api/v1/runners/registration_token`. A runner registered with it belongs to that user and builds all projects they own, new ones included: those in their own namespace and in workspaces where they are an owner. A project where they are only a collaborator or a workspace member must be picked. The owner can set the runner to selected projects. An admin can widen it to every project on the instance. Both work in Settings, Runners or with `PUT /api/v1/runners/{id}/projects` ([api-v1.md](api-v1.md#runners)). A runner never takes a job of a project its owner cannot push to, unless it builds the whole instance.

## Register

`POST /api/v1/runners/register`

```json
{ "token": "pgrt_...", "name": "build-1", "labels": ["docker", "linux"], "executor": "docker", "version": "0.1.0" }
```

`201`:

```json
{ "id": 3, "token": "pgr_..." }
```

`401` when the registration token is wrong.

## Ask for a job

`POST /api/v1/runner/jobs/request` with `Authorization: Bearer pgr_...`

```json
{ "version": "0.1.0", "concurrency": 2 }
```

`concurrency` is how many jobs this runner runs at once. The runners view uses it to show how many job slots are in use. The server holds the request open for up to 25 seconds while no job is waiting. Then:

- `204` and no body: no job. Ask again at once.
- `401`: the runner was deleted. Stop.
- `200`: a job. The job is now `running` and belongs to this runner.

```json
{
  "id": 12,
  "token": "pgj_...",
  "pipelineId": 5,
  "name": "test",
  "stage": "test",
  "image": "node:22",
  "script": ["npm ci", "npm test"],
  "variables": { "CI": "true", "CI_COMMIT_SHA": "4f1c...", "MY_VAR": "x" },
  "repo": { "fullName": "kaarel/shop", "cloneUrl": "https://git.example.com/kaarel/shop.git" },
  "sha": "4f1c0a...",
  "ref": "refs/heads/main",
  "timeoutSeconds": 3600
}
```

`image` is empty when the job has none and the pipeline has no default. A docker executor then uses `alpine:3.22`. A shell executor ignores it.

## Run a job

1. Make an empty work folder.
2. Clone the commit: `git init`, `git fetch --depth 1 https://ci-job:<pgj_token>@host/<fullName>.git <sha>`, `git checkout FETCH_HEAD`. Never write the token to the log.
3. Run the script lines in order in one shell (`sh -e`), so a failing line stops the job. Before each line, print `$ <line>` to the log.
   - docker executor: `docker run --rm -v <workdir>:/builds/<fullName> -w /builds/<fullName> -e KEY=VALUE... <image> sh -ec "<script>"`
   - shell executor: `sh -ec "<script>"` in the work folder with the variables in the environment.
4. Stop the job after `timeoutSeconds`. That counts as failed.
5. Delete the work folder.

## Send log output

`POST /api/v1/runner/jobs/{id}/log` with `Authorization: Bearer pgj_...` and `Content-Type: text/plain`. The body is the next chunk of output, up to 1 MB. Send a chunk at least every 2 seconds while there is new output.

`200`:

```json
{ "cancel": false }
```

When `cancel` is true, someone canceled the job. Stop it and finish with `canceled`.

## Finish

`POST /api/v1/runner/jobs/{id}/finish` with `Authorization: Bearer pgj_...`

```json
{ "state": "success", "exitCode": 0 }
```

`state` is `success`, `failed` or `canceled`. After this the job token stops working.

## Job states

`created` waits for an earlier stage. `pending` waits for a runner. `running`, then `success`, `failed`, `canceled`, or `skipped` (an earlier stage failed).
