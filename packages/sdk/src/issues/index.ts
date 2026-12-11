// Soroi Issues: create issues from server code, e.g. from a feedback form. It needs the secret key.
import type { Product } from "../shared.js";
import { appUrl, callApi, DEFAULT_DOMAIN, requireSecretKey } from "../shared.js";

export type IssuesOptions = {
  // The Issues app, e.g. https://issues.example.com for a self-hosted Soroi.
  url?: string;
};

export type NewIssue = {
  // A team key or name of the key's workspace, e.g. "WEB".
  team: string;
  title: string;
  // Markdown.
  description?: string;
  priority?: "none" | "urgent" | "high" | "medium" | "low";
  // Label names. Unknown names are an error.
  labels?: string[];
};

export type IssuesApi = {
  // Resolves with the issue id people see (WEB-12) and its URL.
  create: (issue: NewIssue) => Promise<{ id: string; url: string }>;
};

export function createIssues(
  options: IssuesOptions & { key: string | undefined; domain?: string },
): IssuesApi {
  const url = `${(options.url ?? appUrl("issues", options.domain ?? DEFAULT_DOMAIN)).replace(/\/+$/, "")}/api/sdk/issues`;
  return {
    create: async (issue) =>
      callApi<{ id: string; url: string }>(url, requireSecretKey(options.key, "issues"), issue),
  };
}

// For createSoroi from @soroi/sdk/server: use: [issues()].
export function issues(options: IssuesOptions = {}): Product<"issues", IssuesApi, "server"> {
  return {
    name: "issues",
    runs: "server",
    setup: (setup) => createIssues({ ...options, key: setup.key, domain: setup.domain }),
  };
}
