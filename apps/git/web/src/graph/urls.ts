import type { Repo } from "../app/types";
import { repoBase } from "../browse/urls";

export function graphUrl(repo: Repo, branch = "", page = 1) {
  const q = new URLSearchParams();
  if (branch) q.set("branch", branch);
  if (page > 1) q.set("page", String(page));
  const qs = q.toString();
  return `${repoBase(repo)}/graph${qs ? "?" + qs : ""}`;
}
