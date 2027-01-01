import { describe, expect, it } from "vitest";
import {
  agentCommandSchema,
  AGENT_COMMAND_TYPES,
  COMMAND_SECRET_FIELDS,
  COMMANDS_BY_MODE,
  agentConfigSchema,
  hostAgentConfigSchema,
  pollRequestSchema,
  resultRequestSchema,
} from "~/features/databases/agent-protocol";

describe("agent protocol", () => {
  it("accepts only allowlisted commands with safe names", () => {
    expect(
      agentCommandSchema.safeParse({
        type: "createDatabase",
        database: "app",
        owner: "app_admin",
      }).success,
    ).toBe(true);
    expect(
      agentCommandSchema.safeParse({ type: "shell", command: "rm -rf /" })
        .success,
    ).toBe(false);
    expect(
      agentCommandSchema.safeParse({
        type: "createDatabase",
        database: 'x"; drop',
        owner: "a",
      }).success,
    ).toBe(false);
    expect(
      agentCommandSchema.safeParse({
        type: "rotatePassword",
        role: "a",
        password: "short",
      }).success,
    ).toBe(false);
    expect(
      agentCommandSchema.safeParse({
        type: "backupNow",
        urls: "",
        passphrase: "p",
      }).success,
    ).toBe(false);
  });

  it("names a secret list for every command type", () => {
    expect(Object.keys(COMMAND_SECRET_FIELDS).sort()).toEqual(
      [...AGENT_COMMAND_TYPES].sort(),
    );
    expect(COMMAND_SECRET_FIELDS.createUser).toContain("password");
    expect(COMMAND_SECRET_FIELDS.restore).toEqual(["urls", "passphrase"]);
  });

  it("keeps test restores off database servers", () => {
    expect(COMMANDS_BY_MODE.database).not.toContain("testRestore");
    expect(COMMANDS_BY_MODE["test-restore"]).toEqual(["testRestore"]);
  });

  it("validates polls and results", () => {
    const poll = {
      agentVersion: "0.1.0",
      binarySha256: null,
      metrics: null,
      running: [],
      setup: { state: "running", step: "packages" },
    };
    expect(pollRequestSchema.safeParse(poll).success).toBe(true);
    expect(
      pollRequestSchema.safeParse({ ...poll, binarySha256: "xyz" }).success,
    ).toBe(false);
    expect(
      resultRequestSchema.safeParse({
        commandId: "6f2b7a3e-1111-4222-8333-444455556666",
        ok: true,
        error: null,
        output: { kind: "backup", sizeBytes: 9_000_000, parts: 1 },
      }).success,
    ).toBe(true);
    expect(
      resultRequestSchema.safeParse({
        commandId: "x",
        ok: true,
        error: null,
        output: { kind: "none" },
      }).success,
    ).toBe(false);
  });

  it("keeps host agents apart from database commands and configs", () => {
    expect(COMMANDS_BY_MODE.host).toEqual([]);
    const config = {
      baseUrl: "https://dokkr.test",
      bootstrapToken: null,
      mode: "host",
    };
    expect(hostAgentConfigSchema.safeParse(config).success).toBe(true);
    expect(agentConfigSchema.safeParse(config).success).toBe(false);
    expect(
      resultRequestSchema.safeParse({
        commandId: "6f2b7a3e-1111-4222-8333-444455556666",
        ok: true,
        error: null,
        output: { kind: "deploy", image: "dokkr/web:1", durationMs: 5 },
      }).success,
    ).toBe(true);
  });
});
