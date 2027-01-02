import ts from "typescript";
import { callRoutes } from "./call-routes.ts";
import { commentOf, type Note, told, type Told } from "./comments.ts";
import { failedIn, invalidIn } from "./failure-answers.ts";
import { canActivate, limitIn, nestAnswer, nestGuards, nestInputs, nestRefusal, nestRoutes, nestScope, passportGuard, throttled } from "./nest-routes.ts";
import { nextRoutes } from "./next-routes.ts";
import { isOwn, openProject } from "./project.ts";
import type { Part } from "./requests.ts";
import { joined, type Route } from "./routes.ts";
import { schemaShape } from "./schema-shape.ts";
import { aboutOf, exampleFor, find, hasFile, label, object, put, rows, type Row, type Scalar, type Shape } from "./shape.ts";
import { bind, type Callee, code, declarationOf, functionOf, importOf, nameOf, propertyOf, type Value, valueOf } from "./values.ts";
import { addSchema, type Answer, BASIC, BEARER, type Found, type Framework, nothingFound, readsValidator, role, walkFunction } from "./walk.ts";
import { headline, plural, sentence, singular, words } from "./words.ts";

export interface Param {
  name: string;
  in: "path" | "query" | "header";
  type?: string;
  required?: true;
  about?: string;
  example?: Scalar;
  options?: Scalar[];
}

export interface Endpoint {
  method: string;
  path: string;
  name: string;
  group: string;
  about?: string;
  auth?: true;
  params?: Param[];
  body?: { type: "json" | "form" | "multipart"; fields: Row[]; example: unknown };
  responses: { status: number; about?: string; fields?: Row[]; example?: unknown }[];
}

export interface ApiRead {
  headers: Record<string, string>;
  values: { name: string; secret: true }[];
  endpoints: Endpoint[];
}

let last: ApiRead | undefined;

export function readApi(folder: string): ApiRead {
  if (!openProject(folder) && last) return last;
  const { routes, failureHandlers } = callRoutes();
  const nest = nestRoutes();
  const frameworks: Record<Route["framework"], Framework> = {
    express: made("express", ["request", "reply", "next"], failureHandlers.express),
    fastify: made("fastify", ["request", "reply", "next"], failureHandlers.fastify),
    hono: made("hono", ["context", "next"], failureHandlers.hono),
    nest: made("nest", ["host"], nest.filter),
    next: made("next", ["request", "route"]),
  };
  const api: ApiRead = { headers: {}, values: [], endpoints: [] };
  const seen = new Set<string>();
  for (const route of [...routes, ...nest.routes, ...nextRoutes()]) {
    try {
      const read = endpointOf(route, frameworks[route.framework], nest);
      const key = read && `${read.endpoint.method} ${read.endpoint.path}`;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      api.endpoints.push(read.endpoint);
      if (!read.secret || Object.keys(api.headers).length > 0) continue;
      api.headers[read.secret.header] = read.secret.template;
      api.values.push({ name: read.secret.name, secret: true });
    } catch (error) {
      console.warn(`Soroi APIs could not read ${route.method} ${route.path}.`, error);
    }
  }
  last = clean(api);
  return last;
}

function made(name: Framework["name"], roles: Framework["roles"], onFailure?: Callee): Framework {
  const failureRoles: Framework["roles"] = name === "express" ? ["request", "reply", "next"] : name === "fastify" ? ["request", "reply"] : name === "nest" ? ["host"] : ["context"];
  return { name, roles, failureRoles, onFailure, failed: failedIn(name) };
}

function endpointOf(route: Route, framework: Framework, nest: ReturnType<typeof nestRoutes>) {
  const handler = functionOf(route.handler);
  if (!handler || !isOwn(handler.fn)) return undefined;
  const notes = told(route.comment ?? commentOn(route.handler, handler));
  const above = told(route.groupComment);
  if (notes.hidden || above.hidden) return undefined;

  const found = nothingFound();
  const { path, shape: pathShape } = pathParams(route.path);
  for (const step of route.steps) readStep(step, framework, found);
  if (route.nest) readNest(route, handler, framework, nest, found);
  else walkFunction({ fn: handler.fn, scope: bind(handler, framework.roles.map(role)) }, framework, found, true);
  if (route.schema) readFastifySchema(route.schema, found);
  const isOpen = !found.answers.some(({ status }) => status === 401 || status === 403);
  const secret = isOpen ? undefined : found.secrets[0];

  const hasBody = route.method !== "GET";
  const inputs: Record<Param["in"], Shape> = {
    path: pathShape,
    query: taken(found, "query"),
    header: headersIn(taken(found, "header"), found),
  };
  for (const [name, field] of Object.entries(taken(found, "path").fields ?? {})) {
    if (pathShape.fields![name]?.type === "string" && field.type !== "any") pathShape.fields![name] = { ...field, optional: pathShape.fields![name].optional };
  }
  const bodyPart: Part = found.schemas.form || found.reads.form ? "form" : "body";
  const body = taken(found, bodyPart);
  for (const note of notes.inputs) tellInput(note, [inputs.path, inputs.query, inputs.header, body], hasBody ? body : inputs.query);

  const answers = found.answers.filter(({ status }) => status !== 500);
  if (!answers.some(({ status }) => status < 400)) answers.push({ status: 200, sure: true });
  for (const note of notes.fields) tellField(note, answers);

  const group = notes.group ?? above.group ?? groupOf(route, path);
  const thing = singular(group);
  const endpoint: Endpoint = clean({
    method: route.method,
    path,
    name: notes.name ?? titleOf(route, path),
    group,
    about: notes.about,
    auth: secret && (true as const),
    params: (["path", "query", "header"] as const).flatMap((place) => params(inputs[place], place, thing)),
    body:
      hasBody && (Object.keys(body.fields ?? {}).length > 0 || body.item)
        ? { type: hasFile(body) ? "multipart" : bodyPart === "form" ? "form" : "json", fields: rows(body), example: exampleFor(body, "", thing) }
        : undefined,
    responses: responses(answers, notes, thing),
  });
  return { endpoint, secret };
}

function taken(found: Found, part: Part): Shape {
  const schema = found.schemas[part];
  if (schema) return { ...schema };
  const reads = found.reads[part];
  return { ...object(), ...reads };
}

const USUAL = new Set(["accept", "authorization", "content-type", "cookie", "host", "origin", "referer", "user-agent", "x-forwarded-for", "x-real-ip"]);

function headersIn(shape: Shape, found: Found): Shape {
  const secrets = found.secrets.map(({ header }) => header.toLowerCase());
  const entries = Object.entries(shape.fields ?? {}).filter(([name]) => !USUAL.has(name.toLowerCase()) && !secrets.includes(name.toLowerCase()));
  return object(Object.fromEntries(entries));
}

const SIGN_IN: [RegExp, typeof BEARER][] = [
  [/^(hono\/basic-auth|express-basic-auth|@fastify\/basic-auth)$/, BASIC],
  [/^(hono\/(jwt|jwk|bearer-auth)|express-jwt|passport|@fastify\/(passport|bearer-auth|jwt)|express-oauth2-jwt-bearer)$/, BEARER],
];

function readStep(step: Value, framework: Framework, found: Found): void {
  const value = step.kind === "code" ? valueOf(step) : step;
  const node = value.kind === "code" ? value.node : undefined;
  if (value.kind === "code" && node && ts.isCallExpression(node)) {
    const maker = functionOf(code(node.expression, value.scope));
    if (!maker || !isOwn(maker.fn)) {
      if (readsValidator(value, found)) {
        readHook(value, framework, found);
        return;
      }
      const limit = node.arguments[0] && limitIn(code(node.arguments[0], value.scope), "windowMs");
      if (limit) {
        found.answers.push({ status: 429, about: limit, sure: true });
        return;
      }
      const module = importedFrom(node.expression);
      const known = module && SIGN_IN.find(([pattern]) => pattern.test(module))?.[1];
      if (known) {
        found.secrets.push(known);
        found.answers.push({ status: 401, sure: true });
        return;
      }
    }
  }
  const callee = functionOf(value);
  if (callee && isOwn(callee.fn)) walkFunction({ fn: callee.fn, scope: bind(callee, framework.roles.map(role)) }, framework, found);
}

function importedFrom(node: ts.Expression): string | undefined {
  const root = ts.isPropertyAccessExpression(node) ? node.expression : node;
  return ts.isIdentifier(root) ? importOf(root)?.module : undefined;
}

function readHook(step: Value, framework: Framework, found: Found): void {
  if (step.kind !== "code" || !ts.isCallExpression(step.node) || framework.name !== "hono") return;
  const given = step.node.arguments[2];
  const hook = given && functionOf(code(given, step.scope));
  if (hook && isOwn(hook.fn)) {
    const scope = new Map(bind(hook, []));
    if (hook.fn.parameters[1]) scope.set(hook.fn.parameters[1], role("context"));
    walkFunction({ fn: hook.fn, scope }, framework, found);
    return;
  }
  const error = object({ name: { type: "string", example: "ZodError" }, message: { type: "string", example: '[{"code":"invalid_type","path":["email"],"message":"Invalid input"}]' } });
  found.answers.push({ status: 400, sure: true, shape: object({ success: { type: "boolean", example: false }, error }) });
}

function readNest(route: Route, handler: Callee, framework: Framework, app: ReturnType<typeof nestRoutes>, found: Found): void {
  const nest = route.nest!;
  const main = nestAnswer(nest, route.method);
  if (main) found.answers.push(main);
  for (const guard of nestGuards(nest, app.guards)) {
    if (passportGuard(guard, found)) continue;
    const check = canActivate(guard);
    if (!check) continue;
    const before = found.answers.length;
    walkFunction({ fn: check.fn, scope: bind(check, [role("host")]) }, framework, found);
    if (found.answers.length === before) found.answers.push(nestRefusal(403));
  }
  nestInputs(nest, found);
  walkFunction({ fn: handler.fn, scope: new Map([...handler.scope, ...nestScope(nest)]) }, framework, found);
  const limit = throttled(nest);
  if (limit) found.answers.push({ status: 429, about: limit, sure: true });
  const checked = found.schemas.body ?? found.schemas.query;
  if (app.checks && checked) found.answers.push(invalidIn("nest", firstNeeded(checked)));
}

function firstNeeded(shape: Shape): string {
  return Object.entries(shape.fields ?? {}).find(([, field]) => !field.optional)?.[0] ?? "";
}

const SCHEMA_PARTS: [string, Part][] = [
  ["body", "body"],
  ["querystring", "query"],
  ["query", "query"],
  ["params", "path"],
  ["headers", "header"],
];

function readFastifySchema(from: NonNullable<Route["schema"]>, found: Found): void {
  const value = valueOf(from);
  if (value.kind !== "code") return;
  for (const [name, part] of SCHEMA_PARTS) {
    const given = propertyOf(value.node, name);
    const shape = given && schemaShape(code(given, value.scope));
    if (shape) addSchema(part, shape, found);
  }
  if (found.schemas.body) found.answers.push(invalidIn("fastify", firstNeeded(found.schemas.body)));
  const response = propertyOf(value.node, "response");
  const listed = response && valueOf(code(response, value.scope));
  if (listed?.kind !== "code" || !ts.isObjectLiteralExpression(listed.node)) return;
  for (const property of listed.node.properties) {
    const status = Number(nameOf(property.name, listed.scope));
    const given = Number.isInteger(status) ? propertyOf(listed.node, String(status)) : undefined;
    const shape = given && schemaShape(code(given, listed.scope));
    if (!shape) continue;
    const isSame = (answer: Answer) => answer.status === status && answer.shape !== undefined;
    if (status >= 400 && found.answers.some(isSame)) continue;
    found.answers = found.answers.filter((answer) => answer.status !== status);
    found.answers.push({ status, shape: shape.type === "null" ? undefined : shape, about: shape.type === "null" ? shape.about : undefined, sure: true });
  }
}

function commentOn(handler: Value, { fn }: Callee): string | undefined {
  const node = handler.kind === "code" ? named(handler.node) : undefined;
  const declaration = node && declarationOf(node);
  return (declaration && commentOf(declaration)) ?? commentOf(fn);
}

function named(node: ts.Expression): ts.Identifier | undefined {
  if (ts.isIdentifier(node)) return node;
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.name)) return node.name;
  const isBound = ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "bind";
  return isBound ? named((node.expression as ts.PropertyAccessExpression).expression) : undefined;
}

function pathParams(written: string): { path: string; shape: Shape } {
  const fields: Record<string, Shape> = {};
  const isOptional = /\{\/:\w+\}/.test(written) || /:\w+(\{[^}]*\}|\([^)]*\))?\?/.test(written);
  const path = written
    .replaceAll(/\{(\/:\w+)\}/g, "$1")
    .replaceAll(/:(\w+)(\([^)]*\)|\{[^}]*\})?\??/g, (_, name: string, pattern?: string) => {
      fields[name] = { type: pattern && /^.\^?(\\d|\[0-9\])[+*]?\$?.$/.test(pattern) ? "integer" : "string" };
      return `{${name}}`;
    });
  for (const [, name] of path.matchAll(/\{(\w+)\}/g)) fields[name!] ??= { type: "string" };
  if (isOptional) for (const field of Object.values(fields).slice(-1)) field.optional = true;
  return { path: joined(path), shape: object(fields) };
}

function tellInput({ name, about, example }: Note, among: Shape[], otherwise: Shape): void {
  const shape = among.map((part) => find(part, name)).find((found) => found !== undefined);
  if (shape) {
    shape.about = about ?? shape.about;
    if (example !== undefined) shape.example = example;
    return;
  }
  const type = example === undefined ? "string" : Array.isArray(example) ? "array" : Number.isInteger(example) ? "integer" : typeof example;
  put(otherwise, name.split("."), { type, about, example, optional: true });
}

function tellField({ name, about, example }: Note, answers: Answer[]): void {
  for (const { status, shape } of answers) {
    if (status >= 300) continue;
    const field = ["", "[].", "data.", "data[].", "items[]."].map((start) => find(shape, start + name)).find((found) => found !== undefined);
    if (!field) continue;
    field.about = about ?? field.about;
    if (example !== undefined) field.example = example;
  }
}

function params(shape: Shape, place: Param["in"], thing: string): Param[] {
  return Object.entries(shape.fields ?? {}).map(([name, field]) => {
    const example = exampleFor(field, name, thing);
    const first = Array.isArray(example) ? example[0] : example;
    return clean({
      name,
      in: place,
      type: label(field),
      required: field.optional ? undefined : (true as const),
      about: aboutOf(field),
      example: ["string", "number", "boolean"].includes(typeof first) ? (first as Scalar) : undefined,
      options: field.options ?? field.item?.options,
    });
  });
}

function responses(answers: Answer[], notes: Told, thing: string): Endpoint["responses"] {
  const all = new Map<number, Endpoint["responses"][number]>();
  for (const status of [...new Set(answers.map((answer) => answer.status))]) {
    const same = answers.filter((answer) => answer.status === status);
    const best = same.find(({ shape }) => shape && shape.type !== "any") ?? same[0]!;
    const messages = [...new Set(same.flatMap(({ shape, about }) => about ?? messageIn(shape) ?? []))];
    const isShown = messages.length === 1 && messageIn(best.shape) === messages[0];
    all.set(status, {
      status,
      about: status >= 400 && !isShown && messages.length > 0 ? messages.join("\n") : status < 400 ? best.about : undefined,
      fields: status < 400 && best.shape ? rows(best.shape) : undefined,
      example: best.shape && best.shape.type !== "any" && best.shape.type !== "file" ? exampleFor(best.shape, "", thing) : undefined,
    });
  }
  for (const { name, about, example } of notes.answers) {
    const status = Number(name);
    if (!Number.isInteger(status)) continue;
    const old = all.get(status) ?? { status };
    all.set(status, { ...old, about: about ?? old.about, example: example ?? old.example });
  }
  return [...all.values()].sort((one, other) => one.status - other.status).map(clean);
}

function messageIn(shape: Shape | undefined): string | undefined {
  if (!shape) return undefined;
  if (typeof shape.example === "string") return shape.example;
  const { message, error, detail } = shape.fields ?? {};
  for (const field of [message, error, detail]) {
    if (typeof field?.example === "string") return field.example;
    if (field?.fields) return messageIn(field);
  }
  return undefined;
}

const PLAIN = /^(index|show|store|create|update|destroy|delete|remove|get|list|find|findOne|findAll|getAll|getOne|getById|findById|handler|handle|default|all)$/;

function parts(path: string): string[] {
  return path.split("/").filter((part) => part !== "" && part !== "api" && !/^v\d+$/.test(part));
}

function groupOf(route: Route, path: string): string {
  if (route.group) return sentence(words(route.group));
  return headline(parts(path).find((part) => !part.startsWith("{")) ?? "Other");
}

function titleOf(route: Route, path: string): string {
  const written = route.action ?? (route.handler.kind === "code" ? named(route.handler.node)?.text : undefined);
  const action = written?.replace(/(?<=.)(Handler|Controller|Route)$/, "");
  if (action && !PLAIN.test(action)) return sentence(words(action));
  const all = parts(path);
  const names = all.filter((part) => !part.startsWith("{"));
  const end = words(names.at(-1) ?? "");
  const one = singular(end);
  const isOne = all.at(-1)?.startsWith("{") ?? false;
  const isMany = plural(end) === end;
  if (end === "") return `${route.method} ${path}`;
  if (route.method === "GET") return isOne || !isMany ? `Get ${one}` : `List ${end}`;
  if (route.method === "POST" && !isMany) return names.length > 1 && all.at(-2)?.startsWith("{") ? `${sentence(end)} ${singular(words(names.at(-2)!))}` : sentence(end);
  const verb = { POST: "Create", DELETE: "Delete" }[route.method] ?? "Update";
  return `${verb} ${one}`;
}

function clean<T extends object>(value: T): T {
  const isEmpty = (part: unknown) => part === undefined || (Array.isArray(part) && part.length === 0);
  return Object.fromEntries(Object.entries(value).filter(([name, part]) => name === "endpoints" || !isEmpty(part))) as T;
}
