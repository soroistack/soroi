import type { Provider } from "~/features/integrations/integrations";
import type { Failure } from "~/features/repos/server/service";
import { providerName } from "~/features/integrations/integrations";
import { providerMessage } from "~/features/integrations/server/provider-message";
import { env } from "~/platform/env";
import { outboundFetch } from "~/platform/outbound-fetch";

export interface ProviderAccount {
  provider: Provider;
  baseUrl: string;
  token: string;
  login: string;
}

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

export const apiBase = (a: Pick<ProviderAccount, "provider" | "baseUrl">) =>
  a.provider === "github" ? env.PLAINGIT_GITHUB_API_URL : `${a.baseUrl}/api/v4`;

// Where the account's git and web pages live. GitHub keeps git on github.com, apart from its API.
// With --github-api-url (GitHub Enterprise, or a test server) git is on the API's own host.
export function gitBase(a: Pick<ProviderAccount, "provider" | "baseUrl">) {
  if (a.provider !== "github") return a.baseUrl;
  const api = new URL(env.PLAINGIT_GITHUB_API_URL);
  return api.host === "api.github.com" ? "https://github.com" : api.origin;
}

// Says if a URL is on the account's own git host, the only host its token may go to.
export function onAccountHost(
  a: Pick<ProviderAccount, "provider" | "baseUrl">,
  rawUrl: string,
) {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === "https:" && u.host === new URL(gitBase(a)).host;
  } catch {
    return false;
  }
}

function failureStatus(status: number): Failure["status"] {
  if (status === 403 || status === 404) return status;
  if (status === 405 || status === 406 || status === 409) return 409;
  return 400;
}

export type ProviderResult<T> =
  | { ok: true; status: number; data: T }
  | (Failure & { providerStatus: number });

// One call to the provider's API with the account's token. It follows no redirects, so the token never
// goes to another host. A refusal comes back with the provider's message, like "GitHub: Not Found".
export async function providerRequest<T>(
  a: ProviderAccount,
  method: string,
  path: string,
  body?: unknown,
): Promise<ProviderResult<T>> {
  const name = providerName(a.provider);
  let res: Response;
  try {
    res = await outboundFetch(apiBase(a) + path, {
      method,
      headers: {
        authorization: `Bearer ${a.token}`,
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
    });
  } catch {
    return { ...fail(400, `Could not reach ${name}`), providerStatus: 0 };
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (res.ok) return { ok: true, status: res.status, data: data as T };
  if (res.status === 401)
    return {
      ...fail(
        400,
        `${name} did not accept the token of ${a.login}. Connect the account again in Settings, Integrations`,
      ),
      providerStatus: 401,
    };
  const said = providerMessage(data) || `answered ${res.status}`;
  return {
    ...fail(failureStatus(res.status), `${name}: ${said}`),
    providerStatus: res.status,
  };
}
