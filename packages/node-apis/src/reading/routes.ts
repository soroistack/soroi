import ts from "typescript";
import type { Code, Value } from "./values.ts";

export interface Route {
  framework: "express" | "fastify" | "hono" | "nest" | "next";
  method: string;
  path: string;
  steps: Value[];
  handler: Value;
  comment?: string;
  groupComment?: string;
  group?: string;
  action?: string;
  schema?: Code;
  nest?: { method: ts.MethodDeclaration; controller: ts.ClassDeclaration };
}

export const METHODS = ["get", "post", "put", "patch", "delete"];

export function joined(...parts: string[]): string {
  return `/${parts.join("/")}`.replaceAll(/\/{2,}/g, "/").replace(/(?<=.)\/$/, "");
}
