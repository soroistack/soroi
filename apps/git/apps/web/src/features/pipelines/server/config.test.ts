import { describe, expect, test } from "vitest";
import { jobRuns, parseConfig } from "~/features/pipelines/server/config";

describe("parseConfig", () => {
  test("reads settings, jobs and templates", () => {
    const res = parseConfig(`
image: alpine:3.22
variables:
  PORT: 8080
.template:
  script: echo hidden
build:
  stage: build
  script: make
test:
  script: [go test ./..., go vet ./...]
  only: main
`);
    if (!res.ok) throw new Error(res.error);
    const { config } = res;
    expect(config.image).toBe("alpine:3.22");
    expect(config.variables.PORT).toBe("8080");
    // Templates do not run.
    expect(config.jobs).toHaveLength(2);
    const testJob = config.jobs[1];
    expect(testJob?.stage).toBe("test");
    expect(testJob?.script).toHaveLength(2);
    expect(testJob && jobRuns(testJob, "main")).toBe(true);
    expect(testJob && jobRuns(testJob, "dev")).toBe(false);
  });

  test("default.image and job variables", () => {
    const res = parseConfig(
      "default:\n  image: node:22\nvariables:\n  A: x\njob:\n  script: echo\n  variables:\n    B: 'y'\n",
    );
    if (!res.ok) throw new Error(res.error);
    expect(res.config.image).toBe("node:22");
    expect(res.config.jobs[0]?.variables).toEqual({ B: "y" });
  });

  const bad: [string, string][] = [
    ["job: {stage: build}", "needs a script"],
    ["job: {stage: nope, script: x}", "not in stages"],
    ["stages: [a]\njob: {script: x}", "not in stages"],
    ["just text", "map of jobs"],
    ["variables: {1bad: x}\njob: {script: x}", "variable name"],
    ["job: [unclosed\n", "not valid YAML"],
    ["", "is empty"],
    ["stages: [a]\n", "has no jobs"],
    ["job:\n", "must be a map with a script"],
  ];
  for (const [src, want] of bad) {
    test(`refuses ${JSON.stringify(src)}`, () => {
      const res = parseConfig(src);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain(want);
    });
  }
});
