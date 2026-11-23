import type {
  AppLogRequest,
  DeploymentLogRequest,
} from "~/features/apps/host-protocol";
import type {
  AgentMode,
  PollRequest,
  ResultRequest,
} from "~/features/databases/agent-protocol";
import {
  bootstrapResponseSchema,
  pollResponseSchema,
} from "~/features/databases/agent-protocol";

export type FetchFn = typeof fetch;

export interface OrbitClient {
  bootstrap: (input: {
    bootstrapToken: string;
    agentVersion: string;
    mode: AgentMode;
  }) => Promise<{ agentToken: string; pollIntervalMs: number }>;
  poll: (
    token: string,
    body: PollRequest,
  ) => Promise<ReturnType<typeof pollResponseSchema.parse>>;
  result: (token: string, body: ResultRequest) => Promise<void>;
  deploymentLog: (token: string, body: DeploymentLogRequest) => Promise<void>;
  appLogs: (token: string, body: AppLogRequest) => Promise<void>;
  binary: (
    path: string,
  ) => Promise<{ bytes: Uint8Array; sha256: string | null }>;
}

export function isUnauthorized(error: unknown) {
  return error instanceof Error && error.message.startsWith("401 ");
}

// Talks to Dokkr over HTTPS. The agent never listens on a port; every exchange starts here.
export function createOrbitClient(
  baseUrl: string,
  fetchFn: FetchFn = fetch,
): OrbitClient {
  async function post(
    path: string,
    body: unknown,
    token: string | null,
    timeoutMs: number,
  ) {
    const response = await fetchFn(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(
        `${response.status} ${path}: ${(await response.text()).slice(0, 200)}`,
      );
    }
    return (await response.json()) as unknown;
  }

  return {
    bootstrap: async (input) =>
      bootstrapResponseSchema.parse(
        await post("/api/agent/bootstrap", input, null, 30_000),
      ),
    poll: async (token, body) =>
      pollResponseSchema.parse(
        await post("/api/agent/poll", body, token, 60_000),
      ),
    result: async (token, body) => {
      await post("/api/agent/result", body, token, 30_000);
    },
    deploymentLog: async (token, body) => {
      await post("/api/agent/deployment-log", body, token, 30_000);
    },
    appLogs: async (token, body) => {
      await post("/api/agent/app-logs", body, token, 30_000);
    },
    binary: async (path) => {
      const response = await fetchFn(`${baseUrl}${path}`, {
        signal: AbortSignal.timeout(300_000),
      });
      if (!response.ok) throw new Error(`${response.status} ${path}`);
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        sha256: response.headers.get("x-orbit-agent-sha256"),
      };
    },
  };
}
