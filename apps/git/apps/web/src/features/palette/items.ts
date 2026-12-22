import type {
  CodeMatch,
  PaletteActions,
  PaletteContext,
  PaletteItem,
} from "~/features/palette/palette";
import { appUrl, suiteApps } from "@soroi/suite/urls";
import { escapePath } from "~/features/browse/browse";
import { blobUrl } from "~/features/browse/urls";
import { workspaceLabel } from "~/features/workspaces/workspaces";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

function go(
  a: PaletteActions,
  id: string,
  label: string,
  group: string,
  url: string,
  hint?: string,
): PaletteItem {
  return { id, label, group, hint, run: () => a.go(url) };
}

export function fileItems(
  ctx: PaletteContext,
  a: PaletteActions,
  files: string[] | null,
): PaletteItem[] {
  const repo = ctx.repo;
  if (!repo || !files) return [];
  return files.map((f) => ({
    ...go(a, `f:${f}`, f, "Files", blobUrl(repo, repo.ref, f)),
    mono: true,
  }));
}

// Branch and tag items keep the current file or folder, so switching branch stays on the same path.
export function refItems(
  ctx: PaletteContext,
  a: PaletteActions,
): PaletteItem[] {
  const repo = ctx.repo;
  if (!repo) return [];
  const base = `/${repo.namespace}/${repo.name}`;
  const { path } = ctx.view;
  const kind = ctx.view.kind === "blob" ? "blob" : "tree";
  const target = (ref: string) =>
    `${base}/${kind}/${escapePath(ref)}${path ? `/${escapePath(path)}` : ""}`;
  const current = (ref: string) => (ref === repo.ref ? "current" : undefined);
  return [
    ...repo.branches.map((b) => ({
      ...go(a, `b:${b}`, b, "Branches", target(b), current(b)),
      mono: true,
    })),
    ...repo.tags.map((t) => ({
      ...go(a, `t:${t}`, t, "Tags", target(t), current(t)),
      mono: true,
    })),
  ];
}

export function codeItems(
  ctx: PaletteContext,
  a: PaletteActions,
  matches: CodeMatch[] | null,
): PaletteItem[] {
  const repo = ctx.repo;
  if (!repo || !matches) return [];
  return matches.map((m) => ({
    ...go(
      a,
      `c:${m.path}:${m.line}`,
      `${m.path}:${m.line}`,
      "Code",
      `${blobUrl(repo, repo.ref, m.path)}#L${m.line}`,
    ),
    detail: m.text.trim(),
    mono: true,
  }));
}

export function codeSearchItem(
  ctx: PaletteContext,
  a: PaletteActions,
  query: string,
): PaletteItem | null {
  const q = query.trim();
  if (!ctx.repo || ctx.repo.empty || q.length < 2) return null;
  return {
    id: "code",
    label: `Search code for "${q}"`,
    group: "Code",
    keepsOpen: true,
    run: () => a.open("code", q),
  };
}

// Answers ":42" or "line 42" on a text file.
export function lineItem(
  ctx: PaletteContext,
  query: string,
): PaletteItem | null {
  const m = /^(?::|line\s+)(\d+)$/i.exec(query.trim());
  if (!m || ctx.view.kind !== "blob" || ctx.view.lines === 0) return null;
  const line = Math.min(Math.max(1, Number(m[1])), ctx.view.lines);
  return {
    id: "line",
    label: `Go to line ${line}`,
    group: ctx.view.path,
    run: () => {
      location.hash = `L${line}`;
      document.getElementById(`L${line}`)?.scrollIntoView({ block: "center" });
    },
  };
}

export function commandItems(
  ctx: PaletteContext,
  a: PaletteActions,
  repos: string[] | null,
  allApps: boolean,
): PaletteItem[] {
  const { repo, viewer, pinnedApps } = ctx;
  const items: PaletteItem[] = [];
  if (repo) {
    const base = `/${repo.namespace}/${repo.name}`;
    const g = repo.fullName;
    items.push(go(a, "r:files", "Files", g, base));
    if (!repo.empty) {
      const ref = escapePath(repo.ref);
      items.push(
        {
          id: "r:find",
          label: "Find a file",
          group: g,
          keepsOpen: true,
          run: () => a.open("files"),
        },
        {
          id: "r:search",
          label: "Search code",
          group: g,
          keepsOpen: true,
          run: () => a.open("code"),
        },
        {
          id: "r:switch",
          label: "Switch branch or tag",
          group: g,
          keepsOpen: true,
          run: () => a.open("refs"),
        },
      );
      if (ctx.view.kind === "blob" && ctx.view.lines > 0)
        items.push({
          id: "r:line",
          label: "Go to line",
          group: g,
          hint: ":42",
          keepsOpen: true,
          run: () => a.open("commands", ":"),
        });
      items.push(
        go(a, "r:commits", "Commits", g, `${base}/commits/${ref}`),
        go(a, "r:graph", "Commit graph", g, `${base}/graph`),
        go(a, "r:mrs", "Merge requests", g, `${base}/merge_requests`),
        go(a, "r:pipelines", "Pipelines", g, `${base}/pipelines`),
        go(a, "r:branches", "Branches", g, `${base}/branches`),
        go(a, "r:tags", "Tags", g, `${base}/tags`),
        go(a, "r:compare", "Compare", g, `${base}/compare`),
      );
      if (repo.role !== "read" && !repo.isMirror && repo.branches.length > 1)
        items.push(
          go(
            a,
            "r:newmr",
            "New merge request",
            g,
            `${base}/merge_requests/new`,
          ),
        );
    }
    if (repo.role === "admin")
      items.push(
        go(a, "r:settings", "Repository settings", g, `${base}/settings`),
      );
    items.push({
      id: "r:http",
      label: "Copy HTTPS clone URL",
      group: g,
      run: () => void navigator.clipboard.writeText(repo.cloneHttp),
    });
    if (repo.cloneSsh)
      items.push({
        id: "r:ssh",
        label: "Copy SSH clone URL",
        group: g,
        run: () => void navigator.clipboard.writeText(repo.cloneSsh),
      });
  }

  for (const r of repos ?? [])
    items.push(go(a, `repo:${r}`, r, "Repositories", `/${r}`));

  items.push(go(a, "home", "Home", "Navigation", "/"));
  if (viewer) {
    items.push(
      go(a, "new", "New repository", "Navigation", "/new"),
      go(a, "newworkspace", "New workspace", "Navigation", "/new/workspace"),
      ...ctx.workspaces.map((w) =>
        go(
          a,
          `ws:${w.slug}`,
          w.personal ? `${w.slug} (personal)` : workspaceLabel(w),
          "Workspaces",
          `/${w.slug}`,
        ),
      ),
      go(a, "keys", "SSH keys", "Settings", "/settings/keys"),
      go(a, "tokens", "Access tokens", "Settings", "/settings/tokens"),
      go(a, "appearance", "Appearance", "Settings", "/settings/appearance"),
      go(a, "workspaces", "Workspaces", "Settings", "/settings/workspaces"),
      go(a, "cli", "CLI", "Settings", "/settings/cli"),
      go(
        a,
        "integrations",
        "Integrations",
        "Settings",
        "/settings/integrations",
      ),
      go(a, "runners", "Runners", "Settings", "/settings/runners"),
      go(a, "account", "Account", "Settings", "/settings/account"),
    );
  }
  items.push({
    id: "theme",
    label: "Change theme",
    group: "Settings",
    run: a.cycleTheme,
  });
  if (viewer)
    items.push({
      id: "logout",
      label: "Log out",
      group: "Account",
      run: a.logOut,
    });
  else items.push(go(a, "login", "Log in", "Account", "/login"));
  // The other Soroi apps. Leaving this app is a full page load, not a router navigation.
  // Account is settings, not an app, so it is not listed.
  const apps = suiteApps.filter(
    (app) => app.id !== "git" && app.id !== "account",
  );
  const pinned = pinnedApps.flatMap((id) =>
    apps.filter((app) => app.id === id),
  );
  const more = apps.filter((app) => !pinnedApps.includes(app.id));
  const folded = pinnedApps.length > 0 && !allApps;
  for (const app of folded ? pinned : [...pinned, ...more]) {
    items.push({
      id: `soroi:${app.id}`,
      label: `Soroi ${app.name}`,
      group: "Soroi apps",
      hint: app.job,
      run: () => window.location.assign(appUrl(app.id, SOROI_DOMAIN)),
    });
  }
  if (folded)
    items.push({
      id: "more-apps",
      label: "More apps",
      group: "Soroi apps",
      keepsOpen: true,
      run: a.showAllApps,
    });
  return items;
}
