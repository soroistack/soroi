# pgit

`pgit` is the command-line tool for PlainGit. One binary does two jobs:

- a user CLI for repositories, merge requests, pipelines, job logs and workspaces, like `gh`;
- a CI runner that polls the server for jobs and runs them with docker or sh.

## Install

Build it with Rust 1.87 or newer:

```sh
cargo build --release -p pgit
sudo install -m 755 target/release/pgit /usr/local/bin/pgit
```

The runner also needs `git`, and `docker` for the docker executor.

## Log in

Create an access token in Settings, Access tokens. Then:

```sh
pgit login --url https://git.example.com --token pgt_...
```

This checks the token and saves the URL and token to `~/.config/pgit/config.toml` (mode 0600).
Leave out `--token` to paste it on stdin instead, so it stays out of your shell history.
`pgit logout` removes the file.

## Commands

```text
pgit repo list
pgit repo create <name> [--workspace sunly] [--public] [--description ..]
pgit repo clone <owner/name> [dir] [--https]

pgit mr list [--state open|merged|closed|all]
pgit mr create --title .. [--description ..] [--source <branch>] [--target <branch>]
pgit mr view <n>
pgit mr merge <n> [--keep-branch]
pgit mr comment <n> <body>

pgit pipeline list [--ref ..]
pgit pipeline view <id>
pgit pipeline run [--ref ..]
pgit pipeline cancel <id>
pgit pipeline retry <id>
pgit job log <id> [--follow]

pgit workspace list            # alias: pgit ws
pgit workspace create <slug> [--name ..]

pgit runner register --url .. --token pgrt_... [--name ..] [--labels a,b] [--executor docker|shell] [--config path]
pgit runner run [--config path] [--concurrency N]
pgit runner install-service [--config path] [--output path]
```

Merge request, pipeline and job commands work on the repository of the current folder: pgit reads
`owner/name` from the `origin` remote. Use `-R owner/name` to pick another one.
List and view commands print a table. Add `--json` to get the raw API JSON.
Every command has `--help`.

## Run a CI runner

Get a registration token (`pgrt_...`) from Settings, Runners. Then, as root on the build server:

```sh
pgit runner register --url https://git.example.com --token pgrt_... --labels docker,linux
pgit runner install-service
systemctl daemon-reload && systemctl enable --now pgit-runner
```

As root, the runner config is `/etc/pgit/runner.toml` and jobs run in `/var/lib/pgit-runner/builds`.
As another user, they are `~/.config/pgit/runner.toml` and `~/.cache/pgit/builds`.
The config file has these keys:

```toml
url = "https://git.example.com"
token = "pgr_..."         # runner token, keep it secret
id = 3
name = "build-1"
executor = "docker"       # or "shell"
labels = ["docker", "linux"]
concurrency = 1           # jobs at the same time
# work_dir = "/srv/builds"
```

Notes:

- The docker executor runs each job in its image (`alpine:3.22` when the job has none), with the
  checkout mounted at `/builds/<owner>/<name>`.
- The shell executor runs jobs directly on the machine, as the user that runs pgit. With the
  systemd unit, that is root. Use it only for repositories you trust.
- On SIGINT or SIGTERM the runner stops the running jobs, sends the rest of their logs, reports them
  as failed and exits. A second signal quits at once.
- If the runner is deleted on the server, `pgit runner run` exits with code 3 and the service is not
  restarted. Register it again.

## Pipeline file

Pipelines come from a `.plaingit-ci.yml` file at the root of the repository, in GitLab CI style:

```yaml
default:
  image: node:22

test:
  stage: test
  script:
    - npm ci
    - npm test
```

See "Pipeline file" in [docs/api-v1.md](../../docs/api-v1.md) for all keys, and
[docs/runner-protocol.md](../../docs/runner-protocol.md) for how runners talk to the server.

## Development

```sh
cargo test -p pgit     # unit tests, plus a mock-server test of register, job, log and finish
cargo clippy -p pgit --all-targets
```
