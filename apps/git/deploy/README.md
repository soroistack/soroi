# Hosted deployment

A recipe for a hosted PlainGit on one server: the GHCR image, Postgres, and two named volumes (`plaingit-data` for repositories, job logs and keys, `postgres-data` for the database). It expects a reverse proxy (Caddy, Traefik, nginx) that already runs on the host and terminates TLS.

## Set up

1. While the repository is private, the image is private too. Log in once with a GitHub token that has `read:packages`: `echo "$TOKEN" | docker login ghcr.io -u USERNAME --password-stdin`.
2. Copy this folder to the server, then `cp .env.example .env` and fill it in. `PLAINGIT_VERSION`, `PLAINGIT_URL` and `POSTGRES_PASSWORD` are required.
3. `docker compose up -d`.
4. Point the proxy at `127.0.0.1:3000` (or `PLAINGIT_HTTP_PORT`). Allow large request bodies and long requests, because git pushes and runner long polls go through it. Caddy example:

   ```
   git.example.com {
     reverse_proxy 127.0.0.1:3000
   }
   ```

5. Open the firewall for the SSH port (`PLAINGIT_SSH_PUBLISH`, 2222 by default). SSH goes to the container directly, not through the proxy.
6. Open `PLAINGIT_URL` and create the first account. It becomes the admin. More users: `docker compose exec plaingit plaingit user create --data /data --username mari --email mari@example.com --password '...'`. The container has `PLAINGIT_DATABASE_URL`, so the command uses Postgres.

If the proxy runs in Docker, put both on one network instead of publishing port 3000: add the proxy's network to `plaingit` and proxy to `plaingit:3000`.

## Update

Set the new tag in `PLAINGIT_VERSION`, then `docker compose pull && docker compose up -d`. PlainGit updates its tables on start.

## Backup

`docker compose exec postgres pg_dump -U plaingit plaingit > plaingit.sql`, and a copy of the `plaingit-data` volume. Stop `plaingit` first for a consistent copy.
