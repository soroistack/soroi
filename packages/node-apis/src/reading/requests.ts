import ts from "typescript";
import { exampleOf } from "./example.ts";
import { checker } from "./project.ts";
import type { Shape } from "./shape.ts";
import { numberFor, typeShape } from "./type-shape.ts";
import { type Code, code, constantOf, keyOf, pathOf, type Scope, type Value, valueOf } from "./values.ts";

export type Part = "body" | "form" | "query" | "path" | "header" | "cookie";

const WHOLE: [RegExp, Part][] = [
  [/^request\.(body|json\(\))$/, "body"],
  [/^context\.req\.json\(\)$/, "body"],
  [/^(request\.formData\(\)|context\.req\.(formData|parseBody)\(\))$/, "form"],
  [/^request\.query$/, "query"],
  [/^request\.(nextUrl|url)\.searchParams$/, "query"],
  [/^context\.req\.(query|queries)\(\)$/, "query"],
  [/^(request|route)\.params$/, "path"],
  [/^context\.req\.param\(\)$/, "path"],
  [/^(request\.headers(\(\))?|context\.req\.header\(\)|context\.req\.raw\.headers)$/, "header"],
  [/^request\.(cookies|session|signedCookies)$/, "cookie"],
];
const NAMED: [RegExp, Part][] = [
  [/^request\.(get|header)$/, "header"],
  [/^context\.req\.header$/, "header"],
  [/^context\.req\.(query|queries)$/, "query"],
  [/^context\.req\.param$/, "path"],
];
const TARGETS: Record<string, Part> = {
  json: "body",
  body: "body",
  form: "form",
  query: "query",
  querystring: "query",
  param: "path",
  params: "path",
  header: "header",
  headers: "header",
  cookie: "cookie",
};

export function partNamed(name: unknown): Part | undefined {
  return typeof name === "string" ? TARGETS[name] : undefined;
}

export function partOf(value: Value): Part | undefined {
  const path = pathOf(value);
  if (!path) return undefined;
  if (value.kind === "call" && path === "context.req.valid()") return partNamed(value.args[0] && constantOf(value.args[0]));
  return WHOLE.find(([pattern]) => pattern.test(path))?.[1];
}

export interface Field {
  part: Part;
  path: string[];
}

export function fieldOf(value: Value): Field | undefined {
  if (value.kind === "call" && value.args[0]) {
    const name = constantOf(value.args[0]);
    if (typeof name !== "string") return undefined;
    const named = NAMED.find(([pattern]) => pattern.test(pathOf(value.of) ?? ""))?.[1];
    if (named) return { part: named, path: [name] };
    const owner = value.of.kind === "member" && ["get", "getAll", "has"].includes(value.of.name) ? partOf(value.of.of) : undefined;
    return owner && { part: owner, path: [name] };
  }
  if (value.kind !== "member") return undefined;
  const part = partOf(value.of);
  if (part) return { part, path: [value.name] };
  const outer = fieldOf(value.of);
  return outer && value.of.kind === "member" ? { part: outer.part, path: [...outer.path, value.name] } : undefined;
}

const METHODS = new Set(Object.getOwnPropertyNames(String.prototype).concat(Object.getOwnPropertyNames(Array.prototype)));

export function readField(node: ts.Expression, scope: Scope): (Field & { shape: Shape }) | undefined {
  const parent = node.parent;
  if ((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === node) {
    if (!ts.isPropertyAccessExpression(parent) || !METHODS.has(parent.name.text)) return undefined;
  }
  if (ts.isCallExpression(parent) && parent.expression === node) return undefined;
  const field = fieldOf(valueOf(code(node, scope)));
  return field && { ...field, shape: shapeRead(node, field) };
}

export function destructured(pattern: ts.ObjectBindingPattern, of: Value): (Field & { shape: Shape })[] {
  return pattern.elements.flatMap((element) => {
    if (element.dotDotDotToken) return [];
    const inner: Value = { kind: "member", of, name: keyOf(element) };
    if (ts.isObjectBindingPattern(element.name)) return destructured(element.name, inner);
    const field = fieldOf(inner);
    if (!field || !ts.isIdentifier(element.name)) return [];
    const shape = shapeRead(element.name, field);
    return [{ ...field, shape: element.initializer ? withDefault(shape, code(element.initializer)) : shape }];
  });
}

function withDefault(shape: Shape, from: Code): Shape {
  const value = constantOf(from);
  if (value === undefined || value === null || value === "") return shape;
  const type = typeof value === "number" && shape.type === "string" ? "integer" : shape.type;
  return { ...shape, type, notes: [`Default: ${value}.`] };
}

function shapeRead(node: ts.Expression, { part, path }: Field): Shape {
  const name = path.at(-1)!;
  const isText = part !== "body";
  const type = typeShape(checker.getTypeAtLocation(node), name);
  const isLoose = type.type === "any" || type.type === "null" || (isText && type.type === "object") || (isText && type.type === "array");
  let shape: Shape = isLoose ? { type: isText ? "string" : "any", example: isText ? undefined : exampleOf(numberFor(name).type === "integer" ? "integer" : "string", name) } : { ...type };
  delete shape.nullable;
  let at: ts.Expression = node;
  const { parent } = node;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken && parent.left === node) {
    shape = withDefault(shape, code(parent.right));
    at = parent;
  }
  if (isText && isNumeric(at)) shape = { ...shape, ...numberFor(name), options: undefined };
  if (part !== "path") shape.optional = true;
  return shape;
}

function isNumeric(node: ts.Expression): boolean {
  const { parent } = node;
  if (ts.isPrefixUnaryExpression(parent)) return parent.operator === ts.SyntaxKind.PlusToken;
  if (!ts.isCallExpression(parent)) return false;
  return /^(Number|parseInt|parseFloat|BigInt|Number\.(parseInt|parseFloat))$/.test(parent.expression.getText());
}
