import { expect } from "vitest";
import { client, expectStatus, type Res } from "./api";
import type { Server, User } from "./server";

export type Job = {
  id: number;
  token: string;
  pipelineId: number;
  name: string;
  stage: string;
  image: string;
  script: string[];
  variables: Record<string, string>;
  repo: { fullName: string; cloneUrl: string };
  sha: string;
  ref: string;
  timeoutSeconds: number;
};

export type ProtocolRunner = {
  id: number;
  token: string;
  // request asks for a job like a runner does. It gives up after waitMs and returns null then.
  request(opts?: { waitMs?: number; concurrency?: number }): Promise<Job | null>;
  // next fails the test when no job comes within waitMs.
  next(waitMs?: number): Promise<Job>;
  // none fails the test when a job comes within waitMs.
  none(waitMs?: number): Promise<void>;
  log(job: Job, text: string): Promise<Res>;
  finish(job: Job, state: string, exitCode?: number): Promise<Res>;
};

export async function registrationToken(user: User): Promise<string> {
  const out = expectStatus(await user.api.get("/api/v1/runners/registration_token"), 200);
  expect(out.token).toMatch(/^pgrt_/);
  return out.token;
}

export async function register(server: Server, token: string, name: string, extra: Record<string, unknown> = {}): Promise<Res> {
  return server.anon.post("/api/v1/runners/register", { token, name, labels: ["docker"], executor: "docker", version: "0.0.0-test", ...extra });
}

// protocolRunner registers a runner with the user's registration token and drives the runner protocol by hand.
export async function protocolRunner(server: Server, user: User, name: string): Promise<ProtocolRunner> {
  const reg = expectStatus(await register(server, await registrationToken(user), name), 201);
  return runnerWithToken(server, reg.id, reg.token);
}

export function runnerWithToken(server: Server, id: number, token: string): ProtocolRunner {
  const api = client(server.url, token);
  const request = async (opts: { waitMs?: number; concurrency?: number } = {}) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.waitMs ?? 10_000);
    try {
      const res = await api.post("/api/v1/runner/jobs/request", { version: "0.0.0-test", concurrency: opts.concurrency ?? 1 }, { signal: ctrl.signal });
      if (res.status === 204) return null;
      expect(res.status, res.text).toBe(200);
      return res.json as Job;
    } catch (err) {
      if (ctrl.signal.aborted) return null;
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    id,
    token,
    request,
    next: async (waitMs = 10_000) => {
      const job = await request({ waitMs });
      expect(job, "expected a job").not.toBeNull();
      return job!;
    },
    none: async (waitMs = 1500) => {
      const job = await request({ waitMs });
      expect(job, `expected no job, got ${job?.name} of ${job?.repo.fullName}`).toBeNull();
    },
    log: (job, text) => client(server.url, job.token).post(`/api/v1/runner/jobs/${job.id}/log`, text, { contentType: "text/plain" }),
    finish: (job, state, exitCode = state === "success" ? 0 : 1) =>
      client(server.url, job.token).post(`/api/v1/runner/jobs/${job.id}/finish`, { state, exitCode }),
  };
}
