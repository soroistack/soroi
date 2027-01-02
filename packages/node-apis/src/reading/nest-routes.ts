import { STATUS_CODES } from "node:http";
import ts from "typescript";
import { commentOf } from "./comments.ts";
import { decoratorsOf } from "./decorator-rules.ts";
import { checker, each } from "./project.ts";
import { joined, METHODS, type Route } from "./routes.ts";
import { object, type Shape } from "./shape.ts";
import { numberFor, typeShape } from "./type-shape.ts";
import {
  type Callee,
  type Code,
  code,
  constantOf,
  declarationOf,
  functionOf,
  NOWHERE,
  propertyOf,
  returnsOf,
  type Value,
  valueOf,
} from "./values.ts";
import { type Answer, BASIC, BEARER, type Found, role } from "./walk.ts";

interface App {
  prefix: string;
  guards: ts.Expression[];
  checks: boolean;
  filter?: Callee;
}

export interface NestRoutes {
  routes: Route[];
  guards: ts.Expression[];
  checks: boolean;
  filter?: Callee;
}

export function nestRoutes(): NestRoutes {
  const app: App = { prefix: "", guards: [], checks: false };
  const controllers: ts.ClassDeclaration[] = [];
  each((node) => {
    if (ts.isClassDeclaration(node)) {
      const names = decoratorsOf(node).map(({ name }) => name);
      if (names.includes("Controller")) controllers.push(node);
      if (names.includes("Catch")) app.filter ??= methodOf(node, "catch");
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) setUp(app, node.expression.name.text, node.arguments);
    if (ts.isObjectLiteralExpression(node)) provided(app, node);
  });
  const { prefix, ...rest } = app;
  return { ...rest, routes: controllers.flatMap((controller) => routesIn(controller, prefix)) };
}

function setUp(app: App, name: string, args: readonly ts.Expression[]): void {
  if (name === "setGlobalPrefix" && args[0]) app.prefix = String(constantOf(code(args[0])) ?? "");
  if (name === "useGlobalGuards") app.guards.push(...args);
  if (name === "useGlobalPipes") app.checks ||= args.some((argument) => argument.getText().includes("ValidationPipe"));
}

function provided(app: App, node: ts.ObjectLiteralExpression): void {
  const token = propertyOf(node, "provide")?.getText();
  const used = propertyOf(node, "useClass");
  if (token === "APP_GUARD" && used) app.guards.push(used);
  if (token === "APP_PIPE") app.checks = true;
}

function methodOf(declaration: ts.ClassLikeDeclaration, name: string): Callee | undefined {
  const found = declaration.members.find((part) => ts.isMethodDeclaration(part) && part.name.getText() === name);
  return found && functionOf(code(found as unknown as ts.Expression));
}

function paths(given: ts.Expression | undefined): string[] {
  if (!given) return [""];
  const value = valueOf(code(given));
  if (value.kind === "code" && ts.isArrayLiteralExpression(value.node)) return value.node.elements.flatMap(paths);
  if (value.kind === "code" && ts.isObjectLiteralExpression(value.node)) return paths(propertyOf(value.node, "path"));
  return [String(constantOf(value) ?? "")];
}

function routesIn(controller: ts.ClassDeclaration, prefix: string): Route[] {
  const base = decoratorsOf(controller).find(({ name }) => name === "Controller")?.args[0];
  return controller.members.filter(ts.isMethodDeclaration).flatMap((method) =>
    decoratorsOf(method).flatMap(({ name, args }) => {
      if (!METHODS.includes(name.toLowerCase())) return [];
      return paths(base).flatMap((above) =>
        paths(args[0]).map((path) => ({
          framework: "nest" as const,
          method: name.toUpperCase(),
          path: joined(prefix, above, path),
          steps: [],
          handler: code(method as unknown as ts.Expression),
          comment: commentOf(method),
          groupComment: commentOf(controller),
          group: (controller.name?.text ?? "").replace(/Controller$/, ""),
          action: method.name.getText(),
          nest: { method, controller },
        })),
      );
    }),
  );
}

export function nestScope({ method }: NonNullable<Route["nest"]>): Map<ts.Node, Value> {
  const scope = new Map<ts.Node, Value>();
  for (const parameter of method.parameters) {
    const names = decoratorsOf(parameter).map(({ name }) => name);
    if (names.some((name) => name === "Req" || name === "Request")) scope.set(parameter, role("request"));
    if (names.some((name) => name === "Res" || name === "Response")) scope.set(parameter, role("reply"));
  }
  return scope;
}

export function nestInputs({ method }: NonNullable<Route["nest"]>, found: Found): void {
  for (const parameter of method.parameters) {
    const type = checker.getTypeAtLocation(parameter);
    const isOptional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
    for (const { name, args } of decoratorsOf(parameter)) {
      const part = { Body: "body", Query: "query", Param: "path", Headers: "header" }[name] as "body" | "query" | "path" | "header" | undefined;
      const isFile = name === "UploadedFile" || name === "UploadedFiles";
      if (!part && !isFile) continue;
      const given = args[0] && constantOf(code(args[0]));
      const key = typeof given === "string" ? given : undefined;
      if (isFile) {
        const shape: Shape = { type: "file" };
        found.reads.body = object({ ...found.reads.body?.fields, [fileName(method) ?? "file"]: shape });
      } else if (part && key) {
        const pipes = args.slice(1).map((argument) => argument.getText()).join(" ");
        const shape = piped(typeShape(type, key), pipes, key);
        if (isOptional || /DefaultValuePipe|optional:\s*true/.test(pipes)) shape.optional = true;
        found.reads[part] = object({ ...found.reads[part]?.fields, [key]: shape });
      } else if (part) {
        const shape = typeShape(type);
        if (shape.fields || shape.item) found.schemas[part] = shape;
      }
    }
  }
}

function piped(shape: Shape, pipes: string, name: string): Shape {
  if (pipes.includes("ParseIntPipe")) return { type: "integer" };
  if (pipes.includes("ParseUUIDPipe")) return { type: "uuid" };
  if (pipes.includes("ParseFloatPipe")) return numberFor(name);
  return { ...shape };
}

function fileName(method: ts.MethodDeclaration): string | undefined {
  const call = /Files?Interceptor\(\s*["'](.+?)["']/.exec(method.getText());
  return call?.[1];
}

export function nestAnswer({ method }: NonNullable<Route["nest"]>, httpMethod: string): Answer | undefined {
  const isManual = method.parameters.some((parameter) =>
    decoratorsOf(parameter).some(({ name, args }) => ["Res", "Response"].includes(name) && !/passthrough/.test(args[0]?.getText() ?? "")),
  );
  if (isManual) return undefined;
  const given = decoratorsOf(method).find(({ name }) => name === "HttpCode")?.args[0];
  const status = Number((given && constantOf(code(given))) ?? (httpMethod === "POST" ? 201 : 200));
  const signature = checker.getSignatureFromDeclaration(method);
  if (!signature) return { status, sure: true };
  const returned = checker.getReturnTypeOfSignature(signature);
  const awaited = checker.getAwaitedType(returned) ?? returned;
  const isStream = awaited.getSymbol()?.name === "Observable";
  const inner = isStream ? checker.getTypeArguments(awaited as ts.TypeReference)[0]! : awaited;
  const shape = typeShape(inner);
  return { status, shape: shape.type === "null" ? undefined : shape, sure: true };
}

export function nestGuards({ method, controller }: NonNullable<Route["nest"]>, everywhere: ts.Expression[]): ts.Expression[] {
  const own = [controller, method].flatMap((node) => decoratorsOf(node).filter(({ name }) => name === "UseGuards").flatMap(({ args }) => args));
  const opened = [controller, method].flatMap(keysSetTrue);
  return [...everywhere, ...own].filter((guard) => {
    const check = canActivate(guard);
    return !check || !opened.some((key) => keysIn(check.fn).includes(key));
  });
}

function keysIn(node: ts.Node): unknown[] {
  const found: unknown[] = [];
  const step = (at: ts.Node) => {
    if (ts.isCallExpression(at) && at.arguments[0] && /reflector/i.test(at.expression.getText())) found.push(constantOf(code(at.arguments[0])));
    ts.forEachChild(at, step);
  };
  step(node);
  return found.filter((key) => key !== undefined);
}

function keysSetTrue(node: ts.Node): unknown[] {
  return (ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : []).flatMap(({ expression }) => {
    const callee = ts.isCallExpression(expression) ? expression.expression : expression;
    const maker = functionOf(code(callee));
    const made = maker ? returnsOf(maker.fn)[0] : expression;
    if (!made || !ts.isCallExpression(made) || made.expression.getText() !== "SetMetadata") return [];
    const [key, value] = made.arguments;
    return key && value && constantOf(code(value)) === true ? [constantOf(code(key))] : [];
  });
}

function classOf(guard: ts.Expression): ts.ClassLikeDeclaration | undefined {
  const type = ts.isNewExpression(guard) ? guard.expression : guard;
  const declaration = ts.isIdentifier(type) ? declarationOf(type) : undefined;
  return declaration && ts.isClassLike(declaration) ? declaration : undefined;
}

export function canActivate(guard: ts.Expression): Callee | undefined {
  const declaration = classOf(guard);
  return declaration && methodOf(declaration, "canActivate");
}

export function passportGuard(guard: ts.Expression, found: Found): boolean {
  const parent = classOf(guard)?.heritageClauses?.[0]?.types[0]?.expression;
  const call = [guard, parent].find((node) => node && ts.isCallExpression(node) && node.expression.getText() === "AuthGuard");
  if (!call || !ts.isCallExpression(call)) return false;
  const kind = call.arguments[0] && constantOf(code(call.arguments[0]));
  found.secrets.push(kind === "basic" ? BASIC : BEARER);
  found.answers.push(nestRefusal(401));
  return true;
}

export function nestRefusal(status: number): Answer {
  const message: Shape = { type: "string", example: status === 403 ? "Forbidden resource" : STATUS_CODES[status] };
  const fields: Record<string, Shape> = { message };
  if (status === 403) fields.error = { type: "string", example: "Forbidden" };
  fields.statusCode = { type: "integer", example: status };
  return { status, shape: object(fields), sure: true };
}

export function throttled({ method, controller }: NonNullable<Route["nest"]>): string | undefined {
  const [given] = [method, controller].flatMap((node) => decoratorsOf(node).filter(({ name }) => name === "Throttle")).flatMap(({ args }) => args);
  const value = given && valueOf(code(given));
  if (value?.kind !== "code" || !ts.isObjectLiteralExpression(value.node)) return undefined;
  const first = value.node.properties[0];
  return first && ts.isPropertyAssignment(first) ? limitIn(code(first.initializer, NOWHERE), "ttl") : undefined;
}

export function limitIn(from: Code, windowName: string): string | undefined {
  const value = valueOf(from);
  if (value.kind !== "code" || !ts.isObjectLiteralExpression(value.node)) return undefined;
  const window = propertyOf(value.node, windowName);
  const most = propertyOf(value.node, "limit") ?? propertyOf(value.node, "max");
  if (!window || !most) return undefined;
  const [time, count] = [milliseconds(window), constantOf(code(most, value.scope))];
  if (!time || typeof count !== "number") return "Too many requests. Wait, then try again.";
  const minutes = time / 60_000;
  if (minutes === 1) return `More than ${count} requests in a minute.`;
  if (minutes < 1) return `More than ${count} requests in ${time / 1000} seconds.`;
  if (minutes === 60) return `More than ${count} requests in an hour.`;
  return `More than ${count} requests in ${minutes} minutes.`;
}

function milliseconds(node: ts.Expression): number | undefined {
  const value = constantOf(code(node));
  if (typeof value === "number") return value;
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AsteriskToken) {
    const [left, right] = [milliseconds(node.left), milliseconds(node.right)];
    return left && right ? left * right : undefined;
  }
  if (ts.isCallExpression(node) && node.arguments[0]) {
    const unit = { seconds: 1000, minutes: 60_000, hours: 3_600_000 }[node.expression.getText()];
    const amount = milliseconds(node.arguments[0]);
    return unit && amount ? unit * amount : undefined;
  }
  return undefined;
}
