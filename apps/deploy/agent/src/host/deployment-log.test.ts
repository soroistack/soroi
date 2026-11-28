import type { DeploymentLogRequest } from "~/features/apps/host-protocol";
import { describe, expect, it } from "vitest";
import { deploymentLogRequestSchema } from "~/features/apps/host-protocol";

import { createDeploymentLog } from "./deployment-log";
import { createHostTestContext } from "./host-test-context";
import { createScrubber, secretValues } from "./scrub";

const DEPLOYMENT_ID = "6f2b7a3e-1111-4222-8333-444455556666";

describe("deployment log stream", () => {
  it("batches lines, cuts a batch when the stream changes and numbers batches in order", async () => {
    const { ctx, posted } = createHostTestContext();
    const log = createDeploymentLog(ctx, {
      deploymentId: DEPLOYMENT_ID,
      scrub: (text) => text,
    });
    for (let index = 0; index < 450; index += 1)
      log.line("build", `line ${index}`);
    log.line("release", "migrating");
    log.line("deploy", "starting");
    await log.flush();
    expect(
      posted.map((batch) => [batch.stream, batch.seq, batch.lines.length]),
    ).toEqual([
      ["build", 0, 200],
      ["build", 1, 200],
      ["build", 2, 50],
      ["release", 3, 1],
      ["deploy", 4, 1],
    ]);
    expect(posted.flatMap((batch) => batch.lines).slice(198, 202)).toEqual([
      "line 198",
      "line 199",
      "line 200",
      "line 201",
    ]);
    for (const batch of posted) {
      expect(deploymentLogRequestSchema.safeParse(batch).success).toBe(true);
    }
  });

  it("retries a failed batch with the same seq and keeps the order", async () => {
    const received: DeploymentLogRequest[] = [];
    let failures = 2;
    const { ctx } = createHostTestContext({
      postLog: (body) => {
        if (failures > 0) {
          failures -= 1;
          return Promise.reject(new Error("503"));
        }
        received.push(body);
        return Promise.resolve();
      },
    });
    const log = createDeploymentLog(ctx, {
      deploymentId: DEPLOYMENT_ID,
      scrub: (text) => text,
    });
    log.line("build", "first");
    log.line("deploy", "second");
    await log.flush();
    expect(received.map((batch) => [batch.seq, batch.lines])).toEqual([
      [0, ["first"]],
      [1, ["second"]],
    ]);
  });

  it("drops a batch after the last retry and never throws", async () => {
    const { ctx, logs } = createHostTestContext({
      postLog: () => Promise.reject(new Error("down")),
    });
    const log = createDeploymentLog(ctx, {
      deploymentId: DEPLOYMENT_ID,
      scrub: (text) => text,
    });
    log.line("build", "lost");
    await expect(log.flush()).resolves.toBeUndefined();
    expect(logs).toEqual([
      `Dropped 1 log lines of deployment ${DEPLOYMENT_ID}`,
    ]);
  });

  it("scrubs env values, tokens and URL credentials and cuts long lines", async () => {
    const { ctx, posted } = createHostTestContext();
    const scrub = createScrubber(
      secretValues({
        env: {
          API_KEY: "abc",
          SESSION_SECRET: "s3ss10n-s3cret",
          NODE_ENV: "dev",
          PRIVATE_KEY:
            "-----BEGIN KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEF\n-----END KEY-----",
        },
        tokens: ["ghs_token_value_123"],
      }),
    );
    const log = createDeploymentLog(ctx, {
      deploymentId: DEPLOYMENT_ID,
      scrub,
    });
    log.line("build", "key=abc secret=s3ss10n-s3cret env=dev");
    log.line(
      "build",
      "fetch https://x-access-token:ghs_token_value_123@github.com/a/b",
    );
    log.line("build", "connect postgres://app:hunter2hunter2@db:5432/app");
    log.line(
      "build",
      "token ghp_abcdefghijklmnopqrstuvwxyz0123 and glpat-abcdefghijklmnopqrstu",
    );
    log.line("build", "MIIEvQIBADANBgkqhkiG9w0BAQEF");
    log.line("build", "x".repeat(5_000));
    await log.flush();
    expect(posted[0]?.lines.slice(0, 5)).toEqual([
      "key=[redacted] secret=[redacted] env=dev",
      "fetch https://[redacted]@github.com/a/b",
      "connect postgres://[redacted]@db:5432/app",
      "token [redacted] and [redacted]",
      "[redacted]",
    ]);
    expect(posted[0]?.lines[5]).toHaveLength(4_000);
  });
});
