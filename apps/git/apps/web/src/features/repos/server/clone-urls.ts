import { env } from "~/platform/env";

// SSH is off when no port is set. Clients then use the HTTPS URL.
export function cloneUrls(namespace: string, name: string) {
  const path = `${namespace}/${name}.git`;
  const http = `${env.PLAINGIT_URL}/${path}`;
  const port = env.PLAINGIT_SSH_PORT;
  const host = env.PLAINGIT_SSH_HOST;
  if (!port) return { http, ssh: "" };
  if (port === 22) return { http, ssh: `git@${host}:${path}` };
  return { http, ssh: `ssh://git@${host}:${port}/${path}` };
}

export function webUrl(namespace: string, name: string, rest = "") {
  return `${env.PLAINGIT_URL}/${namespace}/${name}${rest}`;
}
