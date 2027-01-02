import { STATUS_CODES } from "node:http";
import ts from "typescript";
import { isOwn } from "./project.ts";
import { object, type Shape } from "./shape.ts";
import {
  bare,
  bind,
  type Callable,
  type Code,
  code,
  constantOf,
  declarationOf,
  type Failure,
  functionOf,
  importOf,
  nameOf,
  NOWHERE,
  propertyOf,
  returnsOf,
  type Scope,
  type Value,
  valueOf,
} from "./values.ts";
import { writtenShape } from "./written-shape.ts";

const letters = (name: string) => name.toLowerCase().replaceAll(/[^a-z]/g, "");

const STATUSES = new Map(Object.entries(STATUS_CODES).map(([status, name]) => [letters(name!), Number(status)]));
STATUSES.set("unprocessableentity", 422);
STATUSES.set("payloadtoolarge", 413);

export function statusNamed(name: string): number | undefined {
  return STATUSES.get(letters(name.replace(/(Exception|Error)$/, ""))) ?? STATUSES.get(letters(name));
}

export function constant(value: string | number | null): Value {
  return { kind: "constant", value };
}

function textOf(from: Value | undefined): string | undefined {
  const value = from && constantOf(from);
  return typeof value === "string" ? value : undefined;
}

export function failureOf(from: Value, depth = 0): Failure | undefined {
  const value = from.kind === "code" ? valueOf(from) : from;
  if (value.kind === "failure") return value;
  if (value.kind !== "code" || depth > 6) return undefined;
  const { node, scope } = value;
  if (ts.isNewExpression(node)) {
    return instance(node.expression, (node.arguments ?? []).map((argument) => code(argument, scope)), depth);
  }
  if (ts.isBinaryExpression(node)) return failureOf(code(node.right, scope), depth + 1);
  if (!ts.isCallExpression(node)) return undefined;
  const args = node.arguments.map((argument) => code(argument, scope));
  const callee = bare(node.expression);
  if (callee.getText() === "Object.assign" && args[0]) {
    const failure = failureOf(args[0], depth + 1);
    return failure && args[1] ? extended(failure, args[1]) : failure;
  }
  const made = functionOf(code(callee, scope));
  if (made && isOwn(made.fn)) {
    for (const returned of returnsOf(made.fn)) {
      const failure = failureOf(code(returned, bind(made, args)), depth + 1);
      if (failure) return failure;
    }
    return undefined;
  }
  if (ts.isPropertyAccessExpression(callee)) return named(callee.name.text, args);
  return ts.isIdentifier(callee) && importOf(callee)?.module === "http-errors" ? httpError(args) : undefined;
}

function httpError(args: Code[]): Failure {
  const values = args.map(constantOf);
  const status = values.find((value) => typeof value === "number") ?? 500;
  const failure = plain(status, values.find((value) => typeof value === "string") ?? STATUS_CODES[status]);
  const extra = args.find(({ node }) => ts.isObjectLiteralExpression(node));
  return extra ? extended(failure, extra) : failure;
}

export function named(name: string, args: Code[]): Failure | undefined {
  const status = statusNamed(name);
  return status && status >= 400 ? plain(status, textOf(args[0]) ?? STATUS_CODES[status]) : undefined;
}

export function plain(status: number, message?: string): Failure {
  return { kind: "failure", classes: ["Error", "HttpError"], status, message, fields: {} };
}

function extended(failure: Failure, extra: Code): Failure {
  const value = valueOf(extra);
  if (value.kind !== "code" || !ts.isObjectLiteralExpression(value.node)) return failure;
  const fields = { ...failure.fields };
  for (const property of value.node.properties) {
    const name = nameOf(property.name, value.scope);
    const given = name && propertyOf(value.node, name);
    if (given) fields[name] = code(given, value.scope);
  }
  return settled({ ...failure, fields });
}

function settled(failure: Failure): Failure {
  for (const name of ["status", "statusCode", "httpStatus", "code"]) {
    const value = failure.fields[name] && constantOf(failure.fields[name]);
    if (typeof value === "number") return { ...failure, status: value };
  }
  return failure;
}

function instance(type: ts.Expression, args: Value[], depth: number): Failure | undefined {
  const declaration = declarationOf(ts.isPropertyAccessExpression(type) ? type.name : type);
  const name = ts.isPropertyAccessExpression(type) ? type.name.text : type.getText();
  if (declaration && ts.isClassLike(declaration) && isOwn(declaration)) return ownClass(declaration, args, depth);
  const module = ts.isIdentifier(type) ? importOf(type)?.module : undefined;
  if (module === "@nestjs/common") return nestFailure(name, args);
  const [first, second] = args;
  if (name === "HTTPException") {
    const status = (first && constantOf(first)) ?? 500;
    const message = second?.kind === "code" ? propertyOf(second.node, "message") : undefined;
    const failure = plain(Number(status), message && second?.kind === "code" ? textOf(code(message, second.scope)) : undefined);
    return { ...failure, classes: ["HTTPException", "Error"] };
  }
  const status = ts.isPropertyAccessExpression(type) ? statusNamed(name) : undefined;
  return { kind: "failure", classes: [name, "Error"], status, message: textOf(first), fields: {} };
}

function nestFailure(name: string, args: Value[]): Failure | undefined {
  const isPlain = name === "HttpException";
  const status = isPlain ? args[1] && constantOf(args[1]) : statusNamed(name);
  if (typeof status !== "number") return undefined;
  const title = STATUS_CODES[status]!;
  const message = textOf(args[0]);
  const given = args[0] && args[0].kind === "code" && message === undefined ? writtenShape(args[0]) : undefined;
  const text = (value: string | number): Shape => ({ type: typeof value === "number" ? "integer" : "string", example: value });
  const body = given?.fields
    ? given
    : isPlain
      ? object({ statusCode: text(status), message: text(message ?? title) })
      : object({ message: text(message ?? title), ...(message === undefined ? {} : { error: text(title) }), statusCode: text(status) });
  return { kind: "failure", classes: [name, "HttpException", "Error"], status, message: message ?? title, fields: {}, body };
}

function ownClass(declaration: ts.ClassLikeDeclaration, args: Value[], depth: number): Failure | undefined {
  if (depth > 6) return undefined;
  const maker = declaration.members.find((part) => ts.isConstructorDeclaration(part) && part.body !== undefined);
  const scope: Scope = maker ? bind({ fn: maker as unknown as Callable, scope: NOWHERE }, args) : NOWHERE;
  const fields: Record<string, Value> = {};
  for (const part of declaration.members) {
    const name = ts.isPropertyDeclaration(part) ? nameOf(part.name) : undefined;
    if (name && ts.isPropertyDeclaration(part) && part.initializer) fields[name] = code(part.initializer, scope);
  }
  let above = args;
  if (maker && ts.isConstructorDeclaration(maker)) {
    above = [];
    for (const parameter of maker.parameters) {
      if (!ts.isParameterPropertyDeclaration(parameter, maker) || !ts.isIdentifier(parameter.name)) continue;
      fields[parameter.name.text] = scope.get(parameter) ?? code(parameter.name, scope);
    }
    for (const statement of maker.body!.statements) {
      if (!ts.isExpressionStatement(statement)) continue;
      const at = statement.expression;
      if (ts.isCallExpression(at) && at.expression.kind === ts.SyntaxKind.SuperKeyword) {
        above = at.arguments.map((argument) => valueOf(code(argument, scope)));
      }
      if (!ts.isBinaryExpression(at) || at.operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
      if (!ts.isPropertyAccessExpression(at.left) || at.left.expression.kind !== ts.SyntaxKind.ThisKeyword) continue;
      fields[at.left.name.text] = code(at.right, scope);
    }
  }
  const parent = declaration.heritageClauses?.find(({ token }) => token === ts.SyntaxKind.ExtendsKeyword)?.types[0];
  const over = parent && instance(parent.expression, above, depth + 1);
  return settled({
    kind: "failure",
    classes: [declaration.name?.text ?? "", ...(over?.classes ?? [])],
    status: over?.status,
    message: textOf(fields.message) ?? over?.message,
    fields: { ...over?.fields, ...fields },
    body: over?.body,
  });
}
