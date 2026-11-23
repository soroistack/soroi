import { api } from "../app/api";
import { navigate } from "../app/router";
import { cycleTheme } from "../app/theme";
import type { Page, RepoContext } from "../app/types";
import { blobUrl, encodePath } from "../browse/urls";
import { openPalette, type CodeMatch } from "./store";

export type PaletteItem = {
  id: string;
  label: string;
  group: string;
  hint?: string;
  detail?: string;
  mono?: boolean;
  keepsOpen?: boolean;
  run: () => void;
};

function go(id: string, label: string, group: string, url: string, hint?: string): PaletteItem {
  return { id, label, group, hint, run: () => navigate(url) };
}

function repoOf(page: Page): RepoContext | undefined {
  return "repo" in page ? page.repo : undefined;
}

export function fileItems(page: Page, files: string[] | null): PaletteItem[] {
  const repo = repoOf(page);
  if (!repo || !files) return [];
  return files.map((f) => ({ ...go("f:" + f, f, "Files", blobUrl(repo, repo.ref, f)), mono: true }));
}

// refItems keep the current file or folder, so switching branch stays on the same path.
export function refItems(page: Page): PaletteItem[] {
  const repo = repoOf(page);
  if (!repo) return [];
  const base = `/${repo.namespace}/${repo.name}`;
  const path = page.kind === "tree" || page.kind === "blob" ? page.data.path : "";
  const kind = page.kind === "blob" ? "blob" : "tree";
  const target = (ref: string) => `${base}/${kind}/${encodePath(ref)}${path ? "/" + encodePath(path) : ""}`;
  const current = (ref: string) => (ref === repo.ref ? "current" : undefined);
  return [
    ...repo.branches.map((b) => ({ ...go("b:" + b, b, "Branches", target(b), current(b)), mono: true })),
    ...repo.tags.map((t) => ({ ...go("t:" + t, t, "Tags", target(t), current(t)), mono: true })),
  ];
}

export function codeItems(page: Page, matches: CodeMatch[] | null): PaletteItem[] {
  const repo = repoOf(page);
  if (!repo || !matches) return [];
  return matches.map((m) => ({
    ...go(`c:${m.path}:${m.line}`, `${m.path}:${m.line}`, "Code", `${blobUrl(repo, repo.ref, m.path)}#L${m.line}`),
    detail: m.text.trim(),
    mono: true,
  }));
}

export function codeSearchItem(page: Page, query: string): PaletteItem | null {
  const repo = repoOf(page);
  const q = query.trim();
  if (!repo || repo.empty || q.length < 2) return null;
  return { id: "code", label: `Search code for "${q}"`, group: "Code", keepsOpen: true, run: () => openPalette("code", q) };
}

// lineItem answers ":42" or "line 42" on a text file.
export function lineItem(page: Page, query: string): PaletteItem | null {
  const m = query.trim().match(/^(?::|line\s+)(\d+)$/i);
  if (!m || page.kind !== "blob" || !page.data.blob.lines) return null;
  const line = Math.min(Math.max(1, Number(m[1])), page.data.blob.lines.length);
  return {
    id: "line",
    label: `Go to line ${line}`,
    group: page.data.path,
    run: () => {
      location.hash = `L${line}`;
      document.getElementById(`L${line}`)?.scrollIntoView({ block: "center" });
    },
  };
}

export function commandItems(page: Page, repos: string[] | null): PaletteItem[] {
  const repo = repoOf(page);
  const items: PaletteItem[] = [];
  if (repo) {
    const base = `/${repo.namespace}/${repo.name}`;
    const g = `${repo.namespace}/${repo.name}`;
    items.push(go("r:files", "Files", g, base));
    if (!repo.empty) {
      const ref = encodePath(repo.ref);
      items.push(
        { id: "r:find", label: "Find a file", group: g, keepsOpen: true, run: () => openPalette("files") },
        { id: "r:search", label: "Search code", group: g, keepsOpen: true, run: () => openPalette("code") },
        { id: "r:switch", label: "Switch branch or tag", group: g, keepsOpen: true, run: () => openPalette("refs") },
      );
      if (page.kind === "blob" && page.data.blob.lines) {
        items.push({ id: "r:line", label: "Go to line", group: g, hint: ":42", keepsOpen: true, run: () => openPalette("commands", ":") });
      }
      items.push(
        go("r:commits", "Commits", g, `${base}/commits/${ref}`),
        go("r:graph", "Commit graph", g, `${base}/graph`),
        go("r:mrs", "Merge requests", g, `${base}/merge_requests`),
        go("r:pipelines", "Pipelines", g, `${base}/pipelines`),
        go("r:branches", "Branches", g, `${base}/branches`),
        go("r:tags", "Tags", g, `${base}/tags`),
        go("r:compare", "Compare", g, `${base}/compare`),
      );
      if (repo.role !== "read" && !repo.mirrorUrl && repo.branches.length > 1) {
        items.push(go("r:newmr", "New merge request", g, `${base}/merge_requests/new`));
      }
    }
    if (repo.role === "admin") items.push(go("r:settings", "Repository settings", g, `${base}/settings`));
    items.push(
      { id: "r:http", label: "Copy HTTPS clone URL", group: g, run: () => navigator.clipboard.writeText(repo.cloneHttp) },
    );
    if (repo.cloneSsh) {
      items.push({ id: "r:ssh", label: "Copy SSH clone URL", group: g, run: () => navigator.clipboard.writeText(repo.cloneSsh) });
    }
  }

  for (const r of repos ?? []) items.push(go("repo:" + r, r, "Repositories", "/" + r));

  items.push(go("home", "Home", "Navigation", "/"));
  if (page.viewer) {
    items.push(
      go("new", "New repository", "Navigation", "/new"),
      go("newworkspace", "New workspace", "Navigation", "/new/workspace"),
      ...page.viewer.workspaces.map((w) => go("ws:" + w.slug, w.personal ? `${w.slug} (personal)` : w.name, "Workspaces", `/${w.slug}`)),
      go("keys", "SSH keys", "Settings", "/settings/keys"),
      go("tokens", "Access tokens", "Settings", "/settings/tokens"),
      go("appearance", "Appearance", "Settings", "/settings/appearance"),
      go("workspaces", "Workspaces", "Settings", "/settings/workspaces"),
      go("cli", "MCP & CLI", "Settings", "/settings/cli"),
      go("integrations", "Integrations", "Settings", "/settings/integrations"),
      go("runners", "Runners", "Settings", "/settings/runners"),
      go("account", "Account", "Settings", "/settings/account"),
    );
  }
  items.push({ id: "theme", label: "Change theme", group: "Settings", run: () => cycleTheme() });
  if (page.viewer) {
    items.push({
      id: "logout",
      label: "Log out",
      group: "Account",
      run: async () => {
        await api("POST", "/api/logout");
        location.href = "/";
      },
    });
  } else {
    items.push(go("login", "Log in", "Account", "/login"));
  }
  return items;
}
