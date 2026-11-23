import { api } from "../app/api";
import { navigate } from "../app/router";
import { cycleTheme } from "../app/theme";
import type { Page } from "../app/types";
import { openPalette, type PaletteMode } from "./store";

export type PaletteItem = { id: string; label: string; group: string; hint?: string; run: () => void };

function go(id: string, label: string, group: string, url: string, hint?: string): PaletteItem {
  return { id, label, group, hint, run: () => navigate(url) };
}

function encodePath(p: string) {
  return p.split("/").map(encodeURIComponent).join("/");
}

export function buildItems(page: Page, mode: PaletteMode, repos: string[] | null, files: string[] | null): PaletteItem[] {
  const repo = "repo" in page ? page.repo : undefined;
  const base = repo ? `/${repo.namespace}/${repo.name}` : "";

  if (mode === "files") {
    if (!repo || !files) return [];
    const ref = encodePath(repo.ref);
    return files.map((f) => go("f:" + f, f, "Files", `${base}/blob/${ref}/${encodePath(f)}`));
  }

  if (mode === "refs") {
    if (!repo) return [];
    const path = page.kind === "tree" || page.kind === "blob" ? page.data.path : "";
    const kind = page.kind === "blob" ? "blob" : "tree";
    const target = (ref: string) => `${base}/${kind}/${encodePath(ref)}${path ? "/" + encodePath(path) : ""}`;
    return [
      ...repo.branches.map((b) => go("b:" + b, b, "Branches", target(b), b === repo.ref ? "current" : undefined)),
      ...repo.tags.map((t) => go("t:" + t, t, "Tags", target(t), t === repo.ref ? "current" : undefined)),
    ];
  }

  const items: PaletteItem[] = [];
  if (repo) {
    const g = `${repo.namespace}/${repo.name}`;
    items.push(go("r:files", "Files", g, base, "g f"));
    if (!repo.empty) {
      const ref = encodePath(repo.ref);
      items.push(
        { id: "r:find", label: "Find a file", group: g, hint: "t", run: () => openPalette("files") },
        { id: "r:switch", label: "Switch branch or tag", group: g, hint: "w", run: () => openPalette("refs") },
        go("r:commits", "Commits", g, `${base}/commits/${ref}`, "g c"),
        go("r:mrs", "Merge requests", g, `${base}/merge_requests`, "g m"),
        go("r:branches", "Branches", g, `${base}/branches`, "g b"),
        go("r:tags", "Tags", g, `${base}/tags`),
      );
      if (repo.role !== "read" && !repo.mirrorUrl && repo.branches.length > 1) {
        items.push(go("r:newmr", "New merge request", g, `${base}/merge_requests/new`));
      }
    }
    if (repo.role === "admin") items.push(go("r:settings", "Repository settings", g, `${base}/settings`, "g s"));
    items.push(
      { id: "r:http", label: "Copy HTTPS clone URL", group: g, run: () => navigator.clipboard.writeText(repo.cloneHttp) },
      { id: "r:ssh", label: "Copy SSH clone URL", group: g, run: () => navigator.clipboard.writeText(repo.cloneSsh) },
    );
  }

  for (const r of repos ?? []) items.push(go("repo:" + r, r, "Repositories", "/" + r));

  items.push(go("home", "Home", "Navigation", "/", "g h"));
  if (page.viewer) {
    items.push(
      go("new", "New repository", "Navigation", "/new", "n"),
      go("keys", "SSH keys", "Settings", "/settings/keys"),
      go("tokens", "Access tokens", "Settings", "/settings/tokens"),
      go("appearance", "Appearance", "Settings", "/settings/appearance"),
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
