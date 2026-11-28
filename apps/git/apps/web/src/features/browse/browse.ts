import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export interface TreeEntry {
  name: string;
  path: string;
  kind: "dir" | "file" | "symlink" | "submodule";
  size: number;
}

export interface Readme {
  path: string;
  html?: string;
  text?: string;
}

export interface Blob {
  path: string;
  size: number;
  kind: "text" | "image" | "binary" | "large";
  // One HTML string per line, already escaped and highlighted.
  lines?: string[];
  markdown?: string;
}

export interface Ref {
  name: string;
  sha: string;
  subject: string;
  date: number;
  isDefault?: boolean;
}

export interface Commit {
  sha: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: number;
  subject: string;
  body?: string;
}

export interface DiffLine {
  k: " " | "+" | "-";
  o?: number;
  n?: number;
  t: string;
}
export interface Hunk {
  header: string;
  lines: DiffLine[];
}
export interface FileDiff {
  oldPath: string;
  newPath: string;
  status: "added" | "deleted" | "modified" | "renamed";
  binary?: boolean;
  additions: number;
  deletions: number;
  truncated?: boolean;
  hunks: Hunk[];
}
export interface Diff {
  files: FileDiff[];
  truncated?: boolean;
}

export interface BlameChunk {
  sha: string;
  author: string;
  authorDate: number;
  subject: string;
  startLine: number;
  lines: string[];
}

// Builds /ns/name/section/ref/path with each segment escaped.
export function repoUrl(
  fullName: string,
  section: string,
  ref?: string,
  path?: string,
) {
  let url = `/${fullName}/${section}`;
  if (ref) url += `/${escapePath(ref)}`;
  if (path) url += `/${escapePath(path)}`;
  return url;
}

export function escapePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

// The repo header every repo page shows, and the ref the page looks at.
export type RepoHeader = inferRouterOutputs<AppRouter>["browse"]["repo"];
export type RepoView = RepoHeader & { ref: string };
