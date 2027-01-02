import ts from "typescript";
import { commentOf } from "./comments.ts";
import { checker, insideRoot, ownFiles } from "./project.ts";
import { joined, METHODS, type Route } from "./routes.ts";
import { code } from "./values.ts";

const FILE = /^(src\/)?app\/(.*\/)?route\.[jt]sx?$/;

export function nextRoutes(): Route[] {
  return ownFiles.filter((file) => FILE.test(insideRoot(file))).flatMap(routesIn);
}

function routesIn(file: ts.SourceFile): Route[] {
  const module = checker.getSymbolAtLocation(file);
  if (!module) return [];
  const path = pathOf(insideRoot(file));
  return checker.getExportsOfModule(module).flatMap((exported): Route[] => {
    if (!METHODS.includes(exported.name.toLowerCase()) || exported.name !== exported.name.toUpperCase()) return [];
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const declaration = symbol.valueDeclaration;
    const handler =
      declaration && ts.isVariableDeclaration(declaration)
        ? declaration.initializer
        : declaration && ts.isFunctionDeclaration(declaration)
          ? (declaration as unknown as ts.Expression)
          : undefined;
    if (!declaration || !handler) return [];
    return [{ framework: "next", method: exported.name, path, steps: [], handler: code(handler), comment: commentOf(declaration) }];
  });
}

function pathOf(name: string): string {
  const folders = name.replace(/^(src\/)?app\//, "").split("/").slice(0, -1);
  const shown = folders
    .filter((folder) => !/^\(.*\)$/.test(folder) && !folder.startsWith("@"))
    .map((folder) => folder.replace(/^\[{1,2}(?:\.\.\.)?([^\]]+)\]{1,2}$/, "{$1}"));
  return joined(...shown);
}
