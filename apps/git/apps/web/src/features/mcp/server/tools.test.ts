import { describe, expect, it } from "vitest";
import { tools, toolsFor } from "~/features/mcp/server/tools";

const args = {
  repo: "acme/shop",
  path: "README.md",
  number: 1,
  id: 2,
  job_id: 3,
  title: "t",
  source_branch: "b",
  body: "b",
};

describe("MCP tools", () => {
  it("lists every tool for write access", () => {
    expect(toolsFor("write")).toHaveLength(16);
  });

  it("lists only GET tools for read access", () => {
    const names = toolsFor("read").map((tool) => tool.name);
    expect(names).toContain("read_file");
    expect(names).toContain("get_job_log");
    for (const name of [
      "create_merge_request",
      "comment_on_merge_request",
      "merge_merge_request",
      "run_pipeline",
      "retry_pipeline",
      "cancel_pipeline",
    ])
      expect(names).not.toContain(name);
  });

  it("stays in the repository and the workspace of the connection", () => {
    const readFile = tools.find((tool) => tool.name === "read_file");
    const call = (repo: string, path: string) =>
      readFile?.call({ repo, path }, "acme");
    expect(call("acme/shop", "docs/a?b #1.md")).toEqual({
      path: "/api/v1/repos/acme/shop/contents/docs/a%3Fb%20%231.md",
    });
    for (const [repo, path] of [
      ["acme/shop", "../../../../runners/registration_token"],
      ["acme/..", "README.md"],
      ["other/shop", "README.md"],
    ] as const)
      expect(call(repo, path), `${repo} ${path}`).toHaveProperty("error");
  });

  it("sends a body only with POST tools", () => {
    for (const tool of tools) {
      const call = tool.call(args, "acme");
      if ("error" in call) throw new Error(`${tool.name}: ${call.error}`);
      expect(call.path, tool.name).toMatch(/^\/api\/v1\//);
      expect(call.body !== undefined, tool.name).toBe(tool.method === "POST");
    }
  });
});
