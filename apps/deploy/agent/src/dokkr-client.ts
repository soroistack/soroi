import { createWriteStream, openAsBlob } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type {
  AppLogRequest,
  DeploymentLogRequest,
  MoveFileKind,
} from "~/features/apps/host-protocol";
import type {
  AgentMode,
  PollRequest,
  ResultRequest,
} from "~/features/databases/agent-protocol";
import {
  moveFilePath,
  TRANSFER_TOKEN_HEADER,
} from "~/features/apps/host-protocol";
import {
  bootstrapResponseSchema,
  pollResponseSchema,
} from "~/features/databases/agent-protocol";

export type FetchFn = typeof fetch;

export interface DokkrClient {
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
  // The files of an app move, streamed to or from Dokkr's relay. Null status: no connection.
  sendMoveFile: (
    token: string,
    input: MoveFileInput,
  ) => Promise<MoveFileOutcome>;
  fetchMoveFile: (
    token: string,
    input: MoveFileInput,
  ) => Promise<MoveFileOutcome>;
}

interface MoveFileInput {
  moveId: string;
  kind: MoveFileKind;
  path: string;
  transferToken: string;
}

interface MoveFileOutcome {
  status: number | null;
  sizeBytes: number;
}

// A large database or folder takes a while on a slow link.
const MOVE_FILE_TIMEOUT_MS = 6 * 60 * 60_000;

export function isUnauthorized(error: unknown) {
  return error instanceof Error && error.message.startsWith("401 ");
}

// Talks to Dokkr over HTTPS. The agent never listens on a port; every exchange starts here.
export function createDokkrClient(
  baseUrl: string,
  fetchFn: FetchFn = fetch,
): DokkrClient {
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
    sendMoveFile: async (token, input) => {
      const sizeBytes = (await stat(input.path)).size;
      try {
        const response = await fetchFn(
          `${baseUrl}${moveFilePath(input.moveId, input.kind)}`,
          {
            method: "PUT",
            headers: {
              authorization: `Bearer ${token}`,
              [TRANSFER_TOKEN_HEADER]: input.transferToken,
              "content-type": "application/octet-stream",
              "content-length": String(sizeBytes),
            },
            // A file-backed Blob: Bun streams it from disk instead of loading it into memory.
            body: await openAsBlob(input.path),
            signal: AbortSignal.timeout(MOVE_FILE_TIMEOUT_MS),
          },
        );
        await response.body?.cancel();
        return { status: response.status, sizeBytes };
      } catch {
        return { status: null, sizeBytes };
      }
    },
    fetchMoveFile: async (token, input) => {
      try {
        const response = await fetchFn(
          `${baseUrl}${moveFilePath(input.moveId, input.kind)}`,
          {
            headers: {
              authorization: `Bearer ${token}`,
              [TRANSFER_TOKEN_HEADER]: input.transferToken,
            },
            signal: AbortSignal.timeout(MOVE_FILE_TIMEOUT_MS),
          },
        );
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          return { status: response.status, sizeBytes: 0 };
        }
        await pipeline(
          Readable.fromWeb(
            response.body as Parameters<typeof Readable.fromWeb>[0],
          ),
          createWriteStream(input.path, { mode: 0o600 }),
        );
        return {
          status: response.status,
          sizeBytes: (await stat(input.path)).size,
        };
      } catch {
        return { status: null, sizeBytes: 0 };
      }
    },
    binary: async (path) => {
      const response = await fetchFn(`${baseUrl}${path}`, {
        signal: AbortSignal.timeout(300_000),
      });
      if (!response.ok) throw new Error(`${response.status} ${path}`);
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        sha256: response.headers.get("x-dokkr-agent-sha256"),
      };
    },
  };
}
