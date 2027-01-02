// The MCP tools. Each one turns its arguments into an API v1 request, so tools and the API share
// one set of permission checks. Soroi Account lists them as git_<name>.

type Args = Record<string, unknown>;

export interface ApiCall {
  path: string;
  body?: unknown;
}

export interface Tool {
  name: string;
  // Read access lists and runs only the GET tools.
  method: "GET" | "POST";
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
  call: (args: Args, workspace: string) => ApiCall | { error: string };
}

const schema = (required: string[], properties: Record<string, unknown>) => ({
  type: "object" as const,
  properties,
  required,
});

const repoProp = {
  type: "string",
  description: "Repository as owner/name, for example kaarel/shop",
};
const numberProp = { type: "integer", description: "Merge request number" };
const idProp = { type: "integer", description: "Pipeline ID" };

const str = (args: Args, key: string) => {
  const v = args[key];
  return typeof v === "string" ? v : "";
};

// Agents send numbers as JSON numbers or as strings.
const num = (args: Args, key: string) => {
  const v = args[key];
  if (typeof v === "number") return Math.trunc(v);
  if (typeof v === "string") return Number.parseInt(v, 10) || 0;
  return 0;
};

const bool = (args: Args, key: string) => args[key] === true;

function encodePath(path: string) {
  const segments = path.split("/").filter((s) => s !== "" && s !== ".");
  if (segments.includes("..")) return null;
  return segments.map(encodeURIComponent).join("/");
}

function withRepo(
  fn: (base: string, args: Args) => ApiCall | { error: string },
) {
  return (args: Args, workspace: string) => {
    const repo = encodePath(str(args, "repo"));
    const [owner = "", name, extra] = repo?.split("/") ?? [];
    if (!name || extra !== undefined)
      return { error: "repo must look like owner/name" };
    if (owner.toLowerCase() !== workspace)
      return {
        error: `This connection works only in ${workspace}. The person can change its workspace in Soroi Account.`,
      };
    return fn(`/api/v1/repos/${owner}/${name}`, args);
  };
}

export const tools: Tool[] = [
  {
    name: "whoami",
    method: "GET",
    description: "Show the Soroi Git user you act as.",
    inputSchema: schema([], {}),
    call: () => ({ path: "/api/v1/user" }),
  },
  {
    name: "list_repos",
    method: "GET",
    description: "List the repositories of the workspace.",
    inputSchema: schema([], {}),
    call: (_, workspace) => ({
      path: `/api/v1/repos?workspace=${encodeURIComponent(workspace)}`,
    }),
  },
  {
    name: "get_repo",
    method: "GET",
    description: "Show one repository with its clone URLs and default branch.",
    inputSchema: schema(["repo"], { repo: repoProp }),
    call: withRepo((base) => ({ path: base })),
  },
  {
    name: "read_file",
    method: "GET",
    description: "Read a file from a repository at a branch, tag or commit.",
    inputSchema: schema(["repo", "path"], {
      repo: repoProp,
      path: {
        type: "string",
        description: "File path, for example src/main.go",
      },
      ref: {
        type: "string",
        description: "Branch, tag or commit. Defaults to the default branch.",
      },
    }),
    call: withRepo((base, a) => {
      const ref = str(a, "ref");
      const filePath = encodePath(str(a, "path"));
      if (filePath === null) return { error: "path cannot contain .." };
      const path = `${base}/contents/${filePath}`;
      return {
        path: ref ? `${path}?ref=${encodeURIComponent(ref)}` : path,
      };
    }),
  },
  {
    name: "list_merge_requests",
    method: "GET",
    description: "List merge requests of a repository.",
    inputSchema: schema(["repo"], {
      repo: repoProp,
      state: { type: "string", enum: ["open", "merged", "closed", "all"] },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/merge_requests?state=${encodeURIComponent(str(a, "state"))}`,
    })),
  },
  {
    name: "get_merge_request",
    method: "GET",
    description:
      "Show a merge request with its comments, check state and whether it can merge.",
    inputSchema: schema(["repo", "number"], {
      repo: repoProp,
      number: numberProp,
    }),
    call: withRepo((base, a) => ({
      path: `${base}/merge_requests/${num(a, "number")}`,
    })),
  },
  {
    name: "create_merge_request",
    method: "POST",
    description: "Open a merge request from a pushed branch.",
    inputSchema: schema(["repo", "title", "source_branch"], {
      repo: repoProp,
      title: { type: "string" },
      description: { type: "string" },
      source_branch: { type: "string" },
      target_branch: {
        type: "string",
        description: "Defaults to the default branch",
      },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/merge_requests`,
      body: {
        title: str(a, "title"),
        description: str(a, "description"),
        sourceBranch: str(a, "source_branch"),
        targetBranch: str(a, "target_branch"),
      },
    })),
  },
  {
    name: "comment_on_merge_request",
    method: "POST",
    description: "Add a comment to a merge request. Markdown works.",
    inputSchema: schema(["repo", "number", "body"], {
      repo: repoProp,
      number: numberProp,
      body: { type: "string" },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/merge_requests/${num(a, "number")}/comments`,
      body: { body: str(a, "body") },
    })),
  },
  {
    name: "merge_merge_request",
    method: "POST",
    description:
      "Merge an open merge request with a merge commit, or squash it into one commit.",
    inputSchema: schema(["repo", "number"], {
      repo: repoProp,
      number: numberProp,
      delete_source: {
        type: "boolean",
        description: "Delete the source branch after the merge",
      },
      squash: {
        type: "boolean",
        description: "Squash all commits into one instead of a merge commit",
      },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/merge_requests/${num(a, "number")}/merge`,
      body: {
        deleteSource: bool(a, "delete_source"),
        squash: bool(a, "squash"),
      },
    })),
  },
  {
    name: "list_pipelines",
    method: "GET",
    description: "List the last 50 pipelines of a repository, with their jobs.",
    inputSchema: schema(["repo"], {
      repo: repoProp,
      ref: { type: "string", description: "Only this branch or tag" },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/pipelines?ref=${encodeURIComponent(str(a, "ref"))}`,
    })),
  },
  {
    name: "get_pipeline",
    method: "GET",
    description: "Show a pipeline and the state of each job.",
    inputSchema: schema(["repo", "id"], { repo: repoProp, id: idProp }),
    call: withRepo((base, a) => ({
      path: `${base}/pipelines/${num(a, "id")}`,
    })),
  },
  {
    name: "run_pipeline",
    method: "POST",
    description: "Run the pipeline of a branch now.",
    inputSchema: schema(["repo"], {
      repo: repoProp,
      ref: {
        type: "string",
        description: "Branch, defaults to the default branch",
      },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/pipelines`,
      body: { ref: str(a, "ref") },
    })),
  },
  {
    name: "retry_pipeline",
    method: "POST",
    description: "Run a pipeline again for the same commit.",
    inputSchema: schema(["repo", "id"], { repo: repoProp, id: idProp }),
    call: withRepo((base, a) => ({
      path: `${base}/pipelines/${num(a, "id")}/retry`,
      body: {},
    })),
  },
  {
    name: "cancel_pipeline",
    method: "POST",
    description: "Cancel the unfinished jobs of a pipeline.",
    inputSchema: schema(["repo", "id"], { repo: repoProp, id: idProp }),
    call: withRepo((base, a) => ({
      path: `${base}/pipelines/${num(a, "id")}/cancel`,
      body: {},
    })),
  },
  {
    name: "get_job_log",
    method: "GET",
    description:
      "Read the log of a pipeline job. Use it to find why a job failed.",
    inputSchema: schema(["repo", "job_id"], {
      repo: repoProp,
      job_id: { type: "integer" },
    }),
    call: withRepo((base, a) => ({
      path: `${base}/jobs/${num(a, "job_id")}/log`,
    })),
  },
  {
    name: "list_workspaces",
    method: "GET",
    description: "Show the workspace this connection works in.",
    inputSchema: schema([], {}),
    call: (_, workspace) => ({
      path: `/api/v1/workspaces?workspace=${encodeURIComponent(workspace)}`,
    }),
  },
];

// The tools an agent may see and call with this access.
export function toolsFor(access: "read" | "write") {
  return access === "write"
    ? tools
    : tools.filter((tool) => tool.method === "GET");
}
