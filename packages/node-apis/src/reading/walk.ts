import ts from "typescript";
import { constant, failureOf, named, plain, statusNamed } from "./failures.ts";
import { checker, isOwn } from "./project.ts";
import { destructured, type Part, partNamed, partOf, readField } from "./requests.ts";
import { schemaShape } from "./schema-shape.ts";
import { object, put, type Shape } from "./shape.ts";
import { typeShape } from "./type-shape.ts";
import {
  bare,
  bind,
  type Callee,
  type Code,
  code,
  constantOf,
  type Failure,
  functionOf,
  importOf,
  pathOf,
  propertyOf,
  type Role,
  type Scope,
  truth,
  type Value,
  valueOf,
} from "./values.ts";
import { writtenShape } from "./written-shape.ts";

export interface Answer {
  status: number;
  shape?: Shape;
  about?: string;
  sure: boolean;
}

export interface Secret {
  header: string;
  template: string;
  name: string;
}

export interface Found {
  answers: Answer[];
  schemas: Partial<Record<Part, Shape>>;
  reads: Partial<Record<Part, Shape>>;
  secrets: Secret[];
}

export interface Framework {
  name: "express" | "fastify" | "hono" | "nest" | "next";
  roles: Role[];
  onFailure?: Callee;
  failureRoles: Role[];
  failed: (failure: Failure) => Answer | undefined;
}

interface Catch {
  clause: ts.CatchClause;
  scope: Scope;
}

interface Walk {
  framework: Framework;
  found: Found;
  catches: Catch[];
  sure: boolean;
  open: ts.Node[];
  returns?: ts.Node;
}

export function nothingFound(): Found {
  return { answers: [], schemas: {}, reads: {}, secrets: [] };
}

export function role(name: Role): Value {
  return { kind: "role", role: name };
}

export function walkFunction({ fn, scope }: Callee, framework: Framework, found: Found, isMain = false): void {
  const walk: Walk = { framework, found, catches: [], sure: true, open: [fn] };
  if (isMain && framework.name === "fastify") walk.returns = fn;
  visitParameters(fn, scope, walk);
  visitBody(fn.body, scope, walk);
}

function visitParameters(fn: ts.SignatureDeclaration, scope: Scope, walk: Walk): void {
  for (const parameter of fn.parameters) {
    const given = scope.get(parameter);
    if (given && ts.isObjectBindingPattern(parameter.name)) keep(destructured(parameter.name, given), walk);
    if (given?.kind === "role" && given.role === "request") typedRequest(parameter, walk);
  }
}

function keep(fields: { part: Part; path: string[]; shape: Shape }[], walk: Walk): void {
  for (const { part, path, shape } of fields) {
    const reads = (walk.found.reads[part] ??= object());
    put(reads, path, shape);
  }
}

function visitBody(body: ts.ConciseBody, scope: Scope, walk: Walk): void {
  if (ts.isBlock(body)) {
    visit(body, scope, walk);
    return;
  }
  returned(body, scope, walk);
  visit(body, scope, walk);
}

function returned(node: ts.Expression, scope: Scope, walk: Walk): void {
  const at = bare(node);
  if (!walk.returns || enclosing(at) !== walk.returns) return;
  if (ts.isConditionalExpression(at)) {
    returned(at.whenTrue, scope, walk);
    returned(at.whenFalse, scope, walk);
    return;
  }
  const type = checker.getTypeAtLocation(node);
  const shape = writtenShape(code(node, scope));
  if (type.flags & (ts.TypeFlags.Void | ts.TypeFlags.Undefined | ts.TypeFlags.Never)) return;
  const path = pathOf(valueOf(code(at, scope)));
  if (path?.startsWith("reply") || type.getSymbol()?.name === "FastifyReply") return;
  answer({ status: statusSaid(at, scope) ?? 200, shape, sure: walk.sure }, walk);
}

function enclosing(node: ts.Node): ts.Node {
  let at = node.parent;
  while (!ts.isFunctionLike(at)) at = at.parent;
  return at;
}

function answer(given: Answer, walk: Walk): void {
  walk.found.answers.push(given);
}

function visit(node: ts.Node, scope: Scope, walk: Walk): boolean {
  if (ts.isBlock(node) || ts.isCaseOrDefaultClause(node)) {
    for (const statement of node.statements) if (visit(statement, scope, walk)) return true;
    return false;
  }
  if (ts.isIfStatement(node)) return visitIf(node, scope, walk);
  if (ts.isTryStatement(node)) {
    const { catchClause } = node;
    if (!catchClause) return visit(node.tryBlock, scope, walk);
    const ended = visit(node.tryBlock, scope, { ...walk, catches: [{ clause: catchClause, scope }, ...walk.catches] });
    visit(catchClause.block, scope, { ...walk, sure: false });
    return ended && !node.finallyBlock;
  }
  if (ts.isReturnStatement(node)) {
    if (node.expression) {
      returned(node.expression, scope, walk);
      visit(node.expression, scope, walk);
    }
    return true;
  }
  if (ts.isThrowStatement(node)) {
    visit(node.expression, scope, walk);
    const failure = failureOf(code(node.expression, scope));
    if (failure) fail(failure, walk);
    return true;
  }
  if (ts.isConditionalExpression(node)) {
    const test = truth(node.condition, scope);
    visit(node.condition, scope, walk);
    const inner = test === undefined ? { ...walk, sure: false } : walk;
    if (test !== false) visit(node.whenTrue, scope, inner);
    if (test !== true) visit(node.whenFalse, scope, inner);
    return false;
  }
  if (ts.isFunctionLike(node)) {
    const isPassed = ts.isCallExpression(node.parent) || ts.isNewExpression(node.parent);
    if (isPassed && "body" in node && node.body) visit(node.body, scope, { ...walk, sure: false });
    return false;
  }
  if (ts.isVariableDeclaration(node) && node.initializer && ts.isObjectBindingPattern(node.name)) {
    keep(destructured(node.name, valueOf(code(node.initializer, scope))), walk);
  }
  if (ts.isNewExpression(node)) webAnswer(node, scope, walk);
  if (ts.isCallExpression(node)) visitCall(node, scope, walk);
  if (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    typedPart(node, scope, walk);
    const field = readField(node, scope);
    if (field) {
      if (field.part === "header") secret(field.path[0]!, node, walk);
      keep([field], walk);
    }
    cookie(node, scope, walk);
  }
  ts.forEachChild(node, (child) => {
    visit(child, scope, walk);
  });
  return false;
}

function typedRequest(parameter: ts.ParameterDeclaration, walk: Walk): void {
  for (const property of checker.getPropertiesOfType(checker.getTypeAtLocation(parameter))) {
    const part = partNamed(property.name);
    if (part) keepTyped(part, checker.getTypeOfSymbol(property), walk);
  }
}

function typedPart(node: ts.Expression, scope: Scope, walk: Walk): void {
  const part = partOf(valueOf(code(node, scope)));
  if (part && part !== "cookie") keepTyped(part, checker.getTypeAtLocation(node), walk);
}

function keepTyped(part: Part, type: ts.Type, walk: Walk): void {
  const isOwnType = checker.getPropertiesOfType(type).some(({ declarations }) => declarations?.some(isOwn));
  const { fields } = typeShape(type);
  if (!fields || !isOwnType) return;
  keep(Object.entries(fields).map(([name, shape]) => ({ part, path: [name], shape })), walk);
}

function visitIf(node: ts.IfStatement, scope: Scope, walk: Walk): boolean {
  visit(node.expression, scope, walk);
  const test = truth(node.expression, scope);
  const inner = test === undefined ? { ...walk, sure: false } : walk;
  const yes = test !== false && visit(node.thenStatement, scope, inner);
  const no = test !== true && node.elseStatement !== undefined && visit(node.elseStatement, scope, inner);
  if (test === undefined) return yes && no;
  return test ? yes : no;
}

function secret(header: string, node: ts.Node, walk: Walk): void {
  if (!/key|token|auth|secret|signature/i.test(header)) return;
  if (header.toLowerCase() !== "authorization") {
    walk.found.secrets.push({ header, template: "{{apiKey}}", name: "apiKey" });
    return;
  }
  const isBasic = /\bBasic\b/.test(enclosing(node).getText());
  walk.found.secrets.push(isBasic ? BASIC : BEARER);
}

export const BEARER: Secret = { header: "Authorization", template: "Bearer {{token}}", name: "token" };
export const BASIC: Secret = { header: "Authorization", template: "Basic {{credentials}}", name: "credentials" };
export const COOKIE: Secret = { header: "Cookie", template: "{{session}}", name: "session" };

function cookie(node: ts.Expression, scope: Scope, walk: Walk): void {
  const path = pathOf(valueOf(code(node, scope)));
  if (path && /^request\.(cookies(\(\))?|session)\./.test(path)) walk.found.secrets.push(COOKIE);
}

function fail(failure: Failure, walk: Walk): void {
  const [near, ...others] = walk.catches;
  const { framework } = walk;
  const inner: Walk = { ...walk, found: nothingFound(), sure: true, catches: others, returns: undefined };
  if (near) {
    const scope = new Map(near.scope);
    if (near.clause.variableDeclaration) scope.set(near.clause.variableDeclaration, failure);
    visit(near.clause.block, scope, inner);
  } else if (framework.onFailure && !walk.open.includes(framework.onFailure.fn)) {
    const handler = framework.onFailure;
    const scope = bind(handler, [failure, ...framework.failureRoles.map(role)]);
    inner.open = [handler.fn];
    if (framework.name === "fastify") inner.returns = handler.fn;
    visitBody(handler.fn.body, scope, inner);
  }
  const isHandled = near !== undefined || inner.found.answers.length > 0;
  const chosen = inner.found.answers.find(({ sure }) => sure) ?? inner.found.answers[0] ?? (isHandled ? undefined : framework.failed(failure));
  if (chosen) answer({ ...chosen, sure: walk.sure }, walk);
}

function visitCall(node: ts.CallExpression, scope: Scope, walk: Walk): void {
  const callee = bare(node.expression);
  const args = node.arguments.map((argument) => code(argument, scope));
  if (readsSchema(callee, args, scope, walk) || webAnswer(node, scope, walk) || replied(node, scope, walk)) return;
  const value = valueOf(code(callee, scope));
  const path = pathOf(value);
  if (path === "next") {
    const failure = args[0] && failureOf(args[0]);
    if (failure) fail(failure, { ...walk, catches: [] });
    return;
  }
  if (path === "request.jwtVerify") {
    walk.found.secrets.push(BEARER);
    fail({ ...plain(401, "No Authorization was found in request.headers"), fields: { code: constant("FST_JWT_NO_AUTHORIZATION_IN_HEADER") } }, walk);
    return;
  }
  if (path?.startsWith("reply.") && !path.includes("()")) {
    const failure = named(path.slice(6), args);
    if (failure) fail(failure, walk);
    return;
  }
  if (ts.isIdentifier(callee) && importOf(callee)?.module === "next/navigation" && statusNamed(callee.text)) {
    answer({ status: statusNamed(callee.text)!, sure: walk.sure }, walk);
    return;
  }
  const called = functionOf(code(callee, scope));
  if (!called || !isOwn(called.fn) || walk.open.includes(called.fn) || walk.open.length > 6) return;
  const inside = bind(called, args);
  const inner = { ...walk, open: [...walk.open, called.fn] };
  visitParameters(called.fn, inside, inner);
  visitBody(called.fn.body, inside, inner);
}

const PARSES = /^(parse|safeParse|parseAsync|safeParseAsync|validate|validateAsync|validateSync|assert|cast|decode|Parse|Decode|Check)$/;

function readsSchema(callee: ts.Expression, args: Code[], scope: Scope, walk: Walk): boolean {
  const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : "";
  if (!PARSES.test(name)) return false;
  const receiver = ts.isPropertyAccessExpression(callee) ? code(callee.expression, scope) : undefined;
  const pairs: [Code | undefined, Code | undefined][] = [
    [receiver, args[0]],
    [args[0], args[1]],
    [args[1], args[0]],
  ];
  for (const [schema, input] of pairs) {
    if (!schema || !input) continue;
    const value = valueOf(input);
    const part = partOf(value);
    const isSplit = value.kind === "code" && ts.isObjectLiteralExpression(value.node);
    const pieces = isSplit ? partsIn(value) : [];
    if (!part && pieces.length === 0) continue;
    const shape = schemaShape(schema);
    if (!shape) continue;
    if (part) addSchema(part, shape, walk.found);
    for (const [key, from] of pieces) if (shape.fields?.[key]) addSchema(from, shape.fields[key], walk.found);
    if (!/^safe|^validate$|^Check$/.test(name) || (name === "validate" && callsYup(schema))) {
      fail({ kind: "failure", classes: ["ZodError", "ValidationError", "ValiError", "Error"], message: "Invalid input", fields: issues() }, walk);
    }
    return true;
  }
  return false;
}

function callsYup(schema: Code): boolean {
  return /yup|Yup/.test(checker.typeToString(checker.getTypeAtLocation(schema.node))) || /\byup\b/.test(schema.node.getSourceFile().text);
}

function issues(): Record<string, Value> {
  return { name: constant("ZodError") };
}

function partsIn(value: Code): [string, Part][] {
  const { node, scope } = value;
  if (!ts.isObjectLiteralExpression(node)) return [];
  return node.properties.flatMap((property) => {
    const name = property.name?.getText();
    const given = name && propertyOf(node, name);
    const part = given && partOf(valueOf(code(given, scope)));
    return part ? [[name, part] as [string, Part]] : [];
  });
}

export function addSchema(part: Part, shape: Shape, found: Found): void {
  const old = found.schemas[part];
  found.schemas[part] = old?.fields && shape.fields ? { ...shape, fields: { ...old.fields, ...shape.fields } } : shape;
}

export function readsValidator(from: Code, found: Found): boolean {
  const value = valueOf(from);
  if (value.kind !== "code" || !ts.isCallExpression(value.node)) return false;
  const args = value.node.arguments.map((argument) => code(argument, value.scope));
  const target = args.map((argument) => partNamed(constantOf(argument))).find((part) => part !== undefined);
  let isRead = false;
  for (const argument of args) {
    const inner = valueOf(argument);
    if (target) {
      const shape = constantOf(argument) === undefined ? schemaShape(argument) : undefined;
      if (shape?.fields || shape?.item) {
        addSchema(target, shape, found);
        isRead = true;
      }
    } else if (inner.kind === "code" && ts.isObjectLiteralExpression(inner.node)) {
      for (const property of inner.node.properties) {
        const part = partNamed(property.name?.getText());
        const given = part && propertyOf(inner.node, property.name!.getText());
        const shape = given && schemaShape(code(given, inner.scope));
        if (!part || !shape) continue;
        addSchema(part, shape, found);
        isRead = true;
      }
    }
  }
  return isRead;
}

const WEB = /^(Response|NextResponse)$/;

function webAnswer(node: ts.CallExpression | ts.NewExpression, scope: Scope, walk: Walk): boolean {
  const args = (node.arguments ?? []).map((argument) => code(argument, scope));
  const isMade = ts.isNewExpression(node);
  const callee = node.expression;
  const type = isMade ? callee : ts.isPropertyAccessExpression(callee) ? callee.expression : undefined;
  if (!type || !WEB.test(type.getText())) return false;
  const name = isMade ? "new" : (callee as ts.PropertyAccessExpression).name.text;
  if (name === "redirect") {
    const status = args[1] && constantOf(args[1]);
    answer({ status: typeof status === "number" ? status : name === "redirect" && type.getText() === "NextResponse" ? 307 : 302, sure: walk.sure }, walk);
    return true;
  }
  if (name !== "new" && name !== "json") return false;
  const options = args[1] && valueOf(args[1]);
  const given = options?.kind === "code" ? propertyOf(options.node, "status") : undefined;
  const status = given && options?.kind === "code" ? constantOf(code(given, options.scope)) : given ? undefined : 200;
  if (typeof status !== "number") return true;
  answer({ status, shape: bodyShape(args[0]), sure: walk.sure }, walk);
  return true;
}

function bodyShape(from: Code | undefined): Shape | undefined {
  if (!from) return undefined;
  const shape = writtenShape(from);
  return shape.type === "null" ? undefined : shape;
}

const SENDS = /^(json|jsonp|send|end|text|html|body|newResponse|sendStatus|sendFile|download|redirect|notFound)$/;

function replied(node: ts.CallExpression, scope: Scope, walk: Walk): boolean {
  const callee = bare(node.expression);
  if (!ts.isPropertyAccessExpression(callee) || !SENDS.test(callee.name.text)) return false;
  const value = valueOf(code(callee.expression, scope));
  const path = pathOf(value);
  const isContext = path === "context";
  if (!isContext && !/^reply(\.\w+\(\))*$/.test(path ?? "")) return false;
  const name = callee.name.text;
  const args = node.arguments.map((argument) => code(argument, scope));
  const last = args.at(-1);
  const number = (from: Code | undefined) => {
    const found = from && constantOf(from);
    return typeof found === "number" ? found : undefined;
  };
  if (isContext && name === "notFound") {
    answer({ status: 404, about: "404 Not Found", sure: walk.sure }, walk);
    return true;
  }
  if (name === "notFound") return false;
  if (name === "redirect") {
    answer({ status: number(args[0]) ?? number(last) ?? 302, sure: walk.sure }, walk);
    return true;
  }
  if (name === "sendStatus") {
    const status = number(args[0]);
    if (status) answer({ status, sure: walk.sure }, walk);
    return true;
  }
  const chained = chainStatus(value);
  const given = isContext && args.length > 1 ? args[1] : chained;
  const status = given ? statusIn(given) : (statusSaid(node, scope) ?? 200);
  if (status === undefined) return true;
  const failure = !isContext && args[0] ? failureOf(args[0]) : undefined;
  if (failure) {
    fail({ ...failure, status: given ? status : (failure.status ?? status) }, walk);
    return true;
  }
  const shape = name === "sendFile" || name === "download" ? { type: "file" } : bodyShape(args[0]);
  answer({ status, shape, sure: walk.sure }, walk);
  return true;
}

function statusIn(from: Code): number | undefined {
  const status = constantOf(from);
  if (typeof status === "number") return status;
  const value = valueOf(from);
  const given = value.kind === "code" ? propertyOf(value.node, "status") : undefined;
  const inner = given && value.kind === "code" ? constantOf(code(given, value.scope)) : undefined;
  return typeof inner === "number" ? inner : undefined;
}

function chainStatus(value: Value): Code | undefined {
  if (value.kind !== "call") return undefined;
  if (value.of.kind === "member" && ["status", "code"].includes(value.of.name)) return value.args[0];
  return value.of.kind === "member" ? chainStatus(value.of.of) : undefined;
}

function statusSaid(node: ts.Node, scope: Scope): number | undefined {
  let at = node;
  while (!ts.isFunctionLike(at.parent)) {
    const { parent } = at;
    if (ts.isBlock(parent)) {
      for (const statement of parent.statements) {
        if (statement === at) break;
        if (!ts.isExpressionStatement(statement)) continue;
        const said = statement.expression;
        if (ts.isBinaryExpression(said) && pathOf(valueOf(code(said.left, scope))) === "reply.statusCode") {
          return Number(constantOf(code(said.right, scope)));
        }
        const value = valueOf(code(said, scope));
        if (!/^(reply|context)\./.test(pathOf(value) ?? "")) continue;
        const given = chainStatus(value);
        if (given) return statusIn(given);
      }
    }
    at = parent;
  }
  return undefined;
}
