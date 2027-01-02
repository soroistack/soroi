import { statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import ts from "typescript";

const LEFT_OUT = ["**/node_modules", "**/dist", "**/build", "**/coverage", "**/.*"];
const TESTS = /(\.(test|spec)\.[cm]?[jt]sx?|[\\/](__tests__|tests?|e2e)[\\/].*)$/;

export let checker: ts.TypeChecker;
export let ownFiles: ts.SourceFile[];
let root: string;

interface Kept {
  changed: number;
  file: ts.SourceFile;
}

const kept = new Map<string, Kept>();
let program: ts.Program | undefined;

function settings(root: string): { options: ts.CompilerOptions; files: string[] } {
  const options: ts.CompilerOptions = {
    allowJs: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
  };
  const path = ["tsconfig.json", "jsconfig.json"].map((name) => join(root, name)).find(ts.sys.fileExists);
  if (!path) {
    const extensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
    return { options, files: ts.sys.readDirectory(root, extensions, LEFT_OUT) };
  }
  return configured(path, new Set());
}

function configured(path: string, seen: Set<string>): { options: ts.CompilerOptions; files: string[] } {
  seen.add(path);
  const config = ts.parseJsonConfigFileContent(ts.readConfigFile(path, ts.sys.readFile).config, ts.sys, join(path, ".."), undefined, path);
  const files = new Set(config.fileNames);
  let options = config.options;
  for (const reference of config.projectReferences ?? []) {
    const other = ts.resolveProjectReferencePath(reference);
    if (seen.has(other) || !ts.sys.fileExists(other)) continue;
    const inner = configured(other, seen);
    if (files.size === 0) options = inner.options;
    for (const file of inner.files) files.add(file);
  }
  return { options, files: [...files] };
}

function host(options: ts.CompilerOptions): ts.CompilerHost {
  const base = ts.createCompilerHost(options);
  return {
    ...base,
    getSourceFile(path, target) {
      const changed = statSync(path, { throwIfNoEntry: false })?.mtimeMs;
      if (changed === undefined) return undefined;
      const old = kept.get(path);
      if (old?.changed === changed) return old.file;
      const file = base.getSourceFile(path, target);
      if (file) kept.set(path, { changed, file });
      return file;
    },
  };
}

export function openProject(folder: string): boolean {
  root = resolve(folder);
  const { options, files } = settings(root);
  const all: ts.CompilerOptions = {
    ...options,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    composite: false,
    incremental: false,
    types: options.types ?? ["*"],
  };
  const next = ts.createProgram({ rootNames: files, options: all, host: host(all), oldProgram: program });
  const same = program !== undefined && sameFiles(program, next);
  program = next;
  checker = program.getTypeChecker();
  ownFiles = program.getSourceFiles().filter((file) => isOwnFile(file) && !TESTS.test(file.fileName.slice(root.length)));
  return !same;
}

export function insideRoot(file: ts.SourceFile): string {
  return relative(root, file.fileName).split(sep).join("/");
}

function sameFiles(before: ts.Program, after: ts.Program): boolean {
  const files = after.getSourceFiles();
  return files.length === before.getSourceFiles().length && files.every((file) => before.getSourceFile(file.fileName) === file);
}

function isOwnFile(file: ts.SourceFile): boolean {
  return !file.isDeclarationFile && !file.fileName.includes("/node_modules/") && !file.fileName.includes(`${sep}node_modules${sep}`);
}

export function isOwn(node: ts.Node): boolean {
  return isOwnFile(node.getSourceFile());
}

export function each(visit: (node: ts.Node) => void): void {
  const step = (node: ts.Node) => {
    visit(node);
    ts.forEachChild(node, step);
  };
  for (const file of ownFiles) step(file);
}
