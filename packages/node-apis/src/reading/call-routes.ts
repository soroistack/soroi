import ts from "typescript";
import { commentAt, commentOf } from "./comments.ts";
import { checker, each, isOwn } from "./project.ts";
import { METHODS, type Route, joined } from "./routes.ts";
import {
  bare,
  type Callable,
  type Callee,
  type Code,
  code,
  constantOf,
  declarationOf,
  functionOf,
  importOf,
  NOWHERE,
  propertyOf,
  returnsOf,
  type Value,
  valueOf,
} from "./values.ts";

type Framework = "express" | "fastify" | "hono";

interface Router {
  key: ts.Node;
  framework: Framework;
  prefix: string;
}

interface Mount {
  parent: Router;
  child: Router;
  prefix: string;
  steps: Value[];
  at: ts.Node;
}

interface Use {
  router: Router;
  prefix: string;
  step: Value;
  at: ts.Node;
}

interface Written extends Omit<Route, "framework"> {
  router: Router;
  at: ts.Node;
}

export interface CallRoutes {
  routes: Route[];
  failureHandlers: Partial<Record<Framework, Callee>>;
}

const TYPES: Record<string, Framework> = {
  Express: "express",
  Application: "express",
  Router: "express",
  IRouter: "express",
  Hono: "hono",
  HonoBase: "hono",
  OpenAPIHono: "hono",
  FastifyInstance: "fastify",
};
const MODULES: Record<string, Framework> = { express: "express", fastify: "fastify", hono: "hono" };
const HOOKS = ["onRequest", "preParsing", "preValidation", "preHandler"];

function frameworkOf(node: ts.Expression): Framework | undefined {
  const whole = checker.getTypeAtLocation(node);
  const type = whole.isIntersection() ? whole.types[0]! : whole;
  const symbol = type.getSymbol() ?? type.aliasSymbol;
  const file = symbol?.declarations?.[0]?.getSourceFile().fileName ?? "";
  const framework = symbol && TYPES[symbol.name];
  if (framework && new RegExp(`/${framework}[/-]`).test(file)) return framework;
  if (!(type.flags & ts.TypeFlags.Any)) return undefined;
  const made = bare(node);
  if (!ts.isCallExpression(made) && !ts.isNewExpression(made)) return undefined;
  const callee = ts.isPropertyAccessExpression(made.expression) ? made.expression.expression : made.expression;
  const root = ts.isCallExpression(callee) ? callee.arguments[0] : undefined;
  if (root && callee.getText().startsWith("require(") && ts.isStringLiteralLike(root)) return MODULES[root.text];
  return ts.isIdentifier(callee) ? MODULES[importOf(callee)?.module ?? ""] : undefined;
}

function routerOf(node: ts.Expression, depth = 0): Router | undefined {
  const at = bare(node);
  if (depth > 20) return undefined;
  if (ts.isIdentifier(at) || ts.isPropertyAccessExpression(at)) {
    const declaration = declarationOf(ts.isIdentifier(at) ? at : at.name);
    if (!declaration) return undefined;
    if (ts.isVariableDeclaration(declaration) || ts.isPropertyDeclaration(declaration) || ts.isPropertyAssignment(declaration)) {
      const made = declaration.initializer && routerOf(declaration.initializer, depth + 1);
      if (made) return made;
    }
    const value = valueOf(code(at));
    if (value.kind === "code" && value.node !== at) {
      const made = routerOf(value.node, depth + 1);
      if (made) return made;
    }
    const framework = frameworkOf(at) ?? (ts.isParameter(declaration) ? passed.get(declaration) : undefined);
    return framework && { key: declaration, framework, prefix: "" };
  }
  if (ts.isNewExpression(at)) {
    const framework = frameworkOf(at);
    return framework && { key: at, framework, prefix: "" };
  }
  if (!ts.isCallExpression(at)) return undefined;
  const loaded = valueOf(code(at));
  if (loaded.kind === "code" && loaded.node !== at) return routerOf(loaded.node, depth + 1);
  if (ts.isPropertyAccessExpression(at.expression)) {
    const owner = routerOf(at.expression.expression, depth + 1);
    if (owner) {
      const name = at.expression.name.text;
      const path = at.arguments[0] && constantOf(code(at.arguments[0]));
      const isPrefix = name === "basePath" || (name === "route" && at.arguments.length === 1);
      return isPrefix && typeof path === "string" ? { ...owner, prefix: joined(owner.prefix, path) } : owner;
    }
  }
  const maker = functionOf(code(at.expression));
  if (maker && isOwn(maker.fn)) {
    for (const made of returnsOf(maker.fn)) {
      const router = routerOf(made, depth + 1);
      if (router) return router;
    }
  }
  const framework = frameworkOf(at);
  return framework && { key: at, framework, prefix: "" };
}

const passed = new Map<ts.Node, Framework>();

export function callRoutes(): CallRoutes {
  const mounts: Mount[] = [];
  const uses: Use[] = [];
  const written: Written[] = [];
  const failureHandlers: Partial<Record<Framework, Callee>> = {};
  passed.clear();

  const pass = (fn: Callable, at: number, parent: Router, prefix: string, call: ts.Node) => {
    const parameter = fn.parameters[at];
    if (!parameter || !isOwn(fn)) return;
    passed.set(parameter, parent.framework);
    mounts.push({ parent, child: { key: parameter, framework: parent.framework, prefix: "" }, prefix: joined(parent.prefix, prefix), steps: [], at: call });
  };

  const visitCall = (node: ts.CallExpression) => {
    const callee = node.expression;
    const owner = ts.isPropertyAccessExpression(callee) ? routerOf(callee.expression) : undefined;
    if (owner && ts.isPropertyAccessExpression(callee)) {
      visitRouterCall(node, callee.name.text, owner);
      return;
    }
    node.arguments.forEach((argument, at) => {
      const router = ts.isIdentifier(argument) || ts.isPropertyAccessExpression(argument) ? routerOf(argument) : undefined;
      const fn = router && functionOf(code(callee))?.fn;
      if (router && fn) pass(fn, at, router, "", node);
    });
  };

  const visitRouterCall = (node: ts.CallExpression, name: string, router: Router) => {
    const args = node.arguments.flatMap((argument) => flat(code(argument)));
    const first = args[0] && constantOf(args[0]);
    const path = typeof first === "string" ? first : undefined;
    const rest = path === undefined ? args : args.slice(1);
    if (METHODS.includes(name)) {
      if (rest.length === 0 || (path === undefined && router.prefix === "")) return;
      written.push(...routesIn(node, name, router, path ?? "", rest));
    } else if (name === "use" || (name === "route" && rest.length > 0 && path !== undefined)) {
      useAll(node, router, path ?? "", rest);
    } else if (name === "route" && args[0]) written.push(...fastifyRoute(node, router, args[0]));
    else if (name === "register" && args[0]) register(node, router, args[0], args[1]);
    else if (name === "addHook" && HOOKS.includes(path ?? "") && rest[0]) uses.push({ router, prefix: "", step: rest[0], at: node });
    else if ((name === "setErrorHandler" || name === "onError") && args[0]) {
      failureHandlers[router.framework] ??= functionOf(args[0]);
    }
  };

  const useAll = (node: ts.CallExpression, router: Router, prefix: string, args: Code[]) => {
    const steps: Value[] = [];
    for (const argument of args) {
      const child = routerOf(argument.node);
      if (child) mounts.push({ parent: router, child, prefix: joined(router.prefix, prefix), steps: [...steps], at: node });
      else {
        const handler = functionOf(argument);
        if (router.framework === "express" && handler?.fn.parameters.length === 4) failureHandlers.express ??= handler;
        else {
          steps.push(argument);
          uses.push({ router, prefix: joined(router.prefix, prefix), step: argument, at: node });
        }
      }
    }
  };

  const register = (node: ts.CallExpression, router: Router, plugin: Code, options: Code | undefined) => {
    const value = options && valueOf(options);
    const given = value?.kind === "code" ? propertyOf(value.node, "prefix") : undefined;
    const prefix = given && value?.kind === "code" ? constantOf(code(given, value.scope)) : "";
    const fn = functionOf(plugin)?.fn ?? importedLater(plugin.node);
    if (fn) pass(fn, 0, router, typeof prefix === "string" ? prefix : "", node);
  };

  for (let round = 0; round < 3; round++) {
    const known = passed.size;
    mounts.length = uses.length = written.length = 0;
    each((node) => {
      if (ts.isCallExpression(node)) visitCall(node);
    });
    if (passed.size === known) break;
  }

  const places = (router: Router, at: ts.Node, seen: ts.Node[] = []): { prefix: string; steps: Value[] }[] => {
    if (seen.includes(router.key)) return [];
    const own = (prefix: string) =>
      uses.filter((use) => use.router.key === router.key && isBefore(use, at, router.framework) && covers(use.prefix, prefix)).map(({ step }) => step);
    const above = mounts.filter(({ child }) => child.key === router.key);
    if (above.length === 0) return [{ prefix: "", steps: own(router.prefix) }];
    return above.flatMap((mount) =>
      places({ ...mount.parent, prefix: mount.prefix }, mount.at, [...seen, router.key]).map((place) => ({
        prefix: joined(place.prefix, mount.prefix),
        steps: [...place.steps, ...mount.steps.filter((step) => !place.steps.includes(step)), ...own(router.prefix)],
      })),
    );
  };

  const inOrder = written
    .map((route, index) => ({ route, index }))
    .sort((one, other) => (one.route.at.getSourceFile() === other.route.at.getSourceFile() ? one.route.at.getEnd() - other.route.at.getEnd() : one.index - other.index))
    .map(({ route }) => route);
  const routes = inOrder.flatMap(({ router, at, ...route }) => {
    const local = joined(router.prefix, route.path);
    return places({ ...router, prefix: local }, at).map(({ prefix, steps }) => ({
      ...route,
      framework: router.framework,
      path: joined(prefix, local),
      steps: [...steps, ...route.steps],
    }));
  });
  return { routes, failureHandlers };
}

function flat(from: Code): Code[] {
  const value = valueOf(from);
  if (value.kind !== "code" || !ts.isArrayLiteralExpression(value.node)) return [from];
  const { elements } = value.node;
  if (elements.length > 0 && elements.every(ts.isStringLiteralLike)) return [code(elements[0]!, value.scope)];
  return elements.flatMap((element) => flat(code(element, value.scope)));
}

function isBefore(use: Use, at: ts.Node, framework: Framework): boolean {
  if (framework === "fastify" || use.at.getSourceFile() !== at.getSourceFile()) return true;
  return use.at.getEnd() < at.getEnd();
}

function covers(pattern: string, path: string): boolean {
  const start = pattern.replace(/\/?\*.*$/, "");
  return start === "" || start === "/" || path === start || path.startsWith(`${start}/`);
}

function routesIn(node: ts.CallExpression, method: string, router: Router, path: string, args: Code[]): Written[] {
  const handler = args.at(-1)!;
  const callee = node.expression as ts.PropertyAccessExpression;
  const comment = commentAt(node.getSourceFile(), callee.expression.getEnd()) ?? (ts.isExpressionStatement(node.parent) ? commentOf(node.parent) : undefined);
  const route: Written = { router, at: node, method: method.toUpperCase(), path, steps: args.slice(0, -1), handler, comment };
  if (router.framework !== "fastify" || !args[0] || args.length < 2) return [route];
  return [{ ...route, ...optionsIn(args[0]) }];
}

function optionsIn(from: Code): { steps: Value[]; schema?: Code } {
  const value = valueOf(from);
  if (value.kind !== "code") return { steps: [] };
  const at = (name: string) => {
    const given = propertyOf(value.node, name);
    return given && code(given, value.scope);
  };
  const steps = HOOKS.flatMap((name) => {
    const given = at(name);
    return given ? flat(given) : [];
  });
  return { steps, schema: at("schema") };
}

function fastifyRoute(node: ts.CallExpression, router: Router, from: Code): Written[] {
  const value = valueOf(from);
  if (value.kind !== "code") return [];
  const at = (name: string) => {
    const given = propertyOf(value.node, name);
    return given && code(given, value.scope);
  };
  const [method, url, handler] = [at("method"), at("url"), at("handler") ?? methodIn(value, "handler")];
  const path = url && constantOf(url);
  if (!method || typeof path !== "string" || !handler) return [];
  const comment = ts.isExpressionStatement(node.parent) ? commentOf(node.parent) : undefined;
  return flat(method)
    .map(constantOf)
    .filter((name) => typeof name === "string")
    .map((name) => ({ router, at: node, method: name.toUpperCase(), path, handler, comment, ...optionsIn(from) }));
}

function methodIn(value: Code, name: string): Code | undefined {
  if (!ts.isObjectLiteralExpression(value.node)) return undefined;
  const found = value.node.properties.find((property) => ts.isMethodDeclaration(property) && property.name.getText() === name);
  return found && code(found as unknown as ts.Expression, NOWHERE);
}

function importedLater(node: ts.Expression): Callable | undefined {
  const at = bare(node);
  if (!ts.isCallExpression(at) || at.expression.kind !== ts.SyntaxKind.ImportKeyword || !at.arguments[0]) return undefined;
  const module = checker.getSymbolAtLocation(at.arguments[0]);
  const exported = module && checker.getExportsOfModule(module).find(({ name }) => name === "default");
  const symbol = exported && exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
  const declaration = symbol?.declarations?.[0];
  if (declaration && ts.isExportAssignment(declaration)) return functionOf(code(declaration.expression))?.fn;
  return declaration && ts.isFunctionDeclaration(declaration) && declaration.body ? (declaration as Callable) : undefined;
}
