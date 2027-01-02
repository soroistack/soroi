import ts from "typescript";
import { exampleOf } from "./example.ts";
import { checker, isOwn } from "./project.ts";
import type { Scalar, Shape } from "./shape.ts";
import { snake } from "./words.ts";

export type Role = "request" | "reply" | "next" | "context" | "route" | "host";
export type Scope = ReadonlyMap<ts.Node, Value>;

export interface Code {
  kind: "code";
  node: ts.Expression;
  scope: Scope;
}

export interface Failure {
  kind: "failure";
  classes: string[];
  status?: number;
  message?: string;
  fields: Record<string, Value>;
  body?: Shape;
}

export type Value =
  | Code
  | Failure
  | { kind: "constant"; value: Scalar | null }
  | { kind: "role"; role: Role }
  | { kind: "member"; of: Value; name: string }
  | { kind: "call"; of: Value; args: Code[] };

export type Callable = (ts.FunctionDeclaration | ts.MethodDeclaration | ts.ArrowFunction | ts.FunctionExpression) & {
  body: ts.ConciseBody;
};

export interface Callee {
  fn: Callable;
  scope: Scope;
}

export const NOWHERE: Scope = new Map();

export function code(node: ts.Expression, scope: Scope = NOWHERE): Code {
  return { kind: "code", node, scope };
}

export function bare(node: ts.Expression): ts.Expression {
  let at = node;
  while (
    ts.isParenthesizedExpression(at) ||
    ts.isAwaitExpression(at) ||
    ts.isAsExpression(at) ||
    ts.isNonNullExpression(at) ||
    ts.isSatisfiesExpression(at) ||
    ts.isTypeAssertionExpression(at)
  )
    at = at.expression;
  return at;
}

export function symbolOf(node: ts.Node): ts.Symbol | undefined {
  const symbol = ts.isShorthandPropertyAssignment(node.parent)
    ? checker.getShorthandAssignmentValueSymbol(node.parent)
    : checker.getSymbolAtLocation(node);
  return symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

export function declarationOf(node: ts.Node): ts.Declaration | undefined {
  const symbol = symbolOf(node);
  return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

export interface Imported {
  module: string;
  name: string;
}

export function importOf(node: ts.Identifier): Imported | undefined {
  let symbol = checker.getSymbolAtLocation(node);
  for (let step = 0; symbol && step < 10; step++) {
    const declaration = symbol.declarations?.[0];
    const found = declaration && importAt(declaration);
    if (found && !found.module.startsWith(".")) return found;
    if (!(symbol.flags & ts.SymbolFlags.Alias)) return undefined;
    symbol = checker.getImmediateAliasedSymbol(symbol);
  }
  return undefined;
}

function importAt(declaration: ts.Declaration): Imported | undefined {
  if (ts.isVariableDeclaration(declaration) || ts.isBindingElement(declaration)) {
    const variable = ts.isBindingElement(declaration) ? declaration.parent.parent : declaration;
    let from = ts.isVariableDeclaration(variable) ? variable.initializer : undefined;
    let name = ts.isBindingElement(declaration) ? keyOf(declaration) : "default";
    if (from && ts.isPropertyAccessExpression(from)) {
      name = from.name.text;
      from = from.expression;
    }
    if (!from || !ts.isCallExpression(from) || from.expression.getText() !== "require") return undefined;
    const module = from.arguments[0];
    return module && ts.isStringLiteralLike(module) ? { module: module.text, name } : undefined;
  }
  let at: ts.Node = declaration;
  while (!ts.isSourceFile(at) && !ts.isImportDeclaration(at) && !ts.isExportDeclaration(at)) at = at.parent;
  if (ts.isSourceFile(at) || !at.moduleSpecifier || !ts.isStringLiteral(at.moduleSpecifier)) return undefined;
  const named = ts.isImportSpecifier(declaration) || ts.isExportSpecifier(declaration);
  return { module: at.moduleSpecifier.text, name: named ? (declaration.propertyName ?? declaration.name).text : "default" };
}

export function keyOf(element: ts.BindingElement): string {
  const name = element.propertyName ?? element.name;
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : "";
}

export function nameOf(name: ts.PropertyName | undefined, scope: Scope = NOWHERE): string | undefined {
  if (!name) return undefined;
  if (ts.isComputedPropertyName(name)) {
    const value = constantOf(code(name.expression, scope));
    return value === undefined || value === null ? undefined : String(value);
  }
  return ts.isPrivateIdentifier(name) ? undefined : name.text;
}

export function propertyOf(node: ts.Expression, name: string): ts.Expression | undefined {
  if (!ts.isObjectLiteralExpression(node)) return undefined;
  for (const property of node.properties) {
    if (nameOf(property.name) !== name) continue;
    if (ts.isPropertyAssignment(property)) return property.initializer;
    if (ts.isShorthandPropertyAssignment(property)) return property.name;
  }
  return undefined;
}

export function member(of: Value, name: string): Value {
  if (of.kind === "failure") {
    if (name === "message") return { kind: "constant", value: of.message ?? null };
    if (["status", "statusCode"].includes(name) && of.status !== undefined) return { kind: "constant", value: of.status };
    const isCode = ["status", "statusCode", "httpStatus", "code"].includes(name);
    return of.fields[name] ?? (isCode ? { kind: "constant", value: null } : { kind: "member", of, name });
  }
  if (of.kind === "code") {
    const inner = propertyOf(of.node, name);
    return inner ? valueOf(code(inner, of.scope)) : { kind: "member", of, name };
  }
  return { kind: "member", of, name };
}

function assigned(declaration: ts.Node): ts.Expression | undefined {
  if (ts.isExportAssignment(declaration) || ts.isShorthandPropertyAssignment(declaration)) {
    return ts.isExportAssignment(declaration) ? declaration.expression : declaration.name;
  }
  const at = ts.isPropertyAccessExpression(declaration) ? declaration.parent : declaration;
  return ts.isBinaryExpression(at) && at.operatorToken.kind === ts.SyntaxKind.EqualsToken ? at.right : undefined;
}

function bound(declaration: ts.Node, scope: Scope): Value | undefined {
  const given = scope.get(declaration);
  if (given) return given;
  if (ts.isVariableDeclaration(declaration)) {
    if (!declaration.initializer || !(ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const)) return undefined;
    return valueOf(code(declaration.initializer, scope));
  }
  const value = assigned(declaration);
  if (value) return valueOf(code(value, scope));
  if (ts.isBindingElement(declaration) && ts.isObjectBindingPattern(declaration.parent) && !declaration.dotDotDotToken) {
    const whole = bound(declaration.parent.parent, scope);
    return whole && member(whole, keyOf(declaration));
  }
  return undefined;
}

function isKnown(value: Value): boolean {
  if (value.kind === "code") return false;
  return value.kind === "member" || value.kind === "call" ? isKnown(value.of) : true;
}

export function valueOf(from: Code): Value {
  const node = bare(from.node);
  const { scope } = from;
  const itself = code(node, scope);
  if (ts.isIdentifier(node)) {
    const declaration = declarationOf(node);
    return (declaration && bound(declaration, scope)) ?? itself;
  }
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const name = ts.isPropertyAccessExpression(node) ? node.name.text : constantOf(code(node.argumentExpression, scope));
    if (name === undefined || name === null) return itself;
    const declaration = ts.isPropertyAccessExpression(node) ? declarationOf(node.name) : undefined;
    if (declaration && (ts.isVariableDeclaration(declaration) || assigned(declaration))) return bound(declaration, scope) ?? itself;
    const of = valueOf(code(node.expression, scope));
    if (of.kind === "code" && !ts.isObjectLiteralExpression(of.node)) return itself;
    const found = member(of, String(name));
    return found.kind === "member" && !isKnown(found) ? itself : found;
  }
  if (ts.isBinaryExpression(node) && isEither(node)) {
    const left = valueOf(code(node.left, scope));
    if (left.kind === "constant") return left.value === null ? valueOf(code(node.right, scope)) : left;
    return isKnown(left) ? left : itself;
  }
  if (ts.isNewExpression(node) && node.expression.getText() === "URL" && node.arguments?.[0]) {
    const address = valueOf(code(node.arguments[0], scope));
    return isKnown(address) ? address : itself;
  }
  if (ts.isCallExpression(node)) return called(node, scope) ?? itself;
  return itself;
}

export function isEither(node: ts.BinaryExpression): boolean {
  return [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind);
}

function called(node: ts.CallExpression, scope: Scope): Value | undefined {
  const args = node.arguments.map((argument) => code(argument, scope));
  if (ts.isIdentifier(node.expression)) {
    const from = importOf(node.expression);
    if (from?.module === "next/headers" && ["headers", "cookies"].includes(from.name)) {
      return { kind: "member", of: { kind: "role", role: "request" }, name: from.name };
    }
  }
  if (node.expression.getText() === "Object.fromEntries" && args[0]) {
    const inner = valueOf(args[0]);
    return isKnown(inner) ? inner : undefined;
  }
  if (node.expression.getText() === "require" && node.arguments[0]) return required(node.arguments[0]);
  if (!ts.isPropertyAccessExpression(node.expression)) return undefined;
  const of = valueOf(code(node.expression, scope));
  if (!isKnown(of)) return undefined;
  const path = pathOf(of);
  if (path === "host.switchToHttp().getRequest") return { kind: "role", role: "request" };
  if (path === "host.switchToHttp().getResponse") return { kind: "role", role: "reply" };
  const owner = of.kind === "member" ? of.of : undefined;
  if (owner?.kind === "failure" && node.expression.name.text === "getStatus") {
    return { kind: "constant", value: owner.status ?? null };
  }
  return { kind: "call", of, args };
}

function required(module: ts.Expression): Value | undefined {
  const declaration = checker.getSymbolAtLocation(module)?.exports?.get(ts.InternalSymbolName.ExportEquals)?.declarations?.[0];
  return declaration && bound(declaration, NOWHERE);
}

export function pathOf(value: Value): string | undefined {
  if (value.kind === "role") return value.role;
  if (value.kind === "member") {
    const of = pathOf(value.of);
    return of && `${of}.${value.name}`;
  }
  if (value.kind === "call") {
    const of = pathOf(value.of);
    return of && `${of}()`;
  }
  return undefined;
}

function literalOf(type: ts.Type): Scalar | null | undefined {
  if (type.isStringLiteral() || type.isNumberLiteral()) return type.value;
  if (type.flags & ts.TypeFlags.BooleanLiteral) return checker.typeToString(type) === "true";
  if (type.flags & ts.TypeFlags.Null) return null;
  return undefined;
}

export function constantOf(from: Value): Scalar | null | undefined {
  const value = from.kind === "code" ? valueOf(from) : from;
  if (value.kind === "constant") return value.value;
  if (value.kind !== "code") return undefined;
  const { node, scope } = value;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => spoken(span.expression, scope) + span.literal.text).join("");
  }
  if (ts.isConditionalExpression(node)) {
    const test = truth(node.condition, scope);
    return constantOf(code(test === false ? node.whenFalse : node.whenTrue, scope));
  }
  if (ts.isBinaryExpression(node)) {
    if (isEither(node)) return constantOf(code(node.left, scope)) ?? constantOf(code(node.right, scope));
    const [left, right] = [constantOf(code(node.left, scope)), constantOf(code(node.right, scope))];
    const isSum = node.operatorToken.kind === ts.SyntaxKind.PlusToken;
    const isText = typeof left === "string" || typeof right === "string";
    return isSum && isText ? `${left ?? spoken(node.left, scope)}${right ?? spoken(node.right, scope)}` : undefined;
  }
  if (ts.isCallExpression(node)) return undefined;
  return literalOf(checker.getTypeAtLocation(node));
}

function spoken(node: ts.Expression, scope: Scope): string {
  const known = constantOf(code(node, scope));
  if (known !== undefined && known !== null) return String(known);
  const value = valueOf(code(node, scope));
  const at = value.kind === "code" ? value.node : bare(node);
  const name =
    value.kind === "member" ? value.name : ts.isPropertyAccessExpression(at) ? at.name.text : ts.isIdentifier(at) ? at.text : "";
  if (name === "") return "118";
  const isNumber = (checker.getTypeAtLocation(at).flags & ts.TypeFlags.NumberLike) !== 0;
  return String(exampleOf(isNumber ? "integer" : "string", snake(name)));
}

export function truth(node: ts.Expression, scope: Scope): boolean | undefined {
  const at = bare(node);
  if (ts.isPrefixUnaryExpression(at) && at.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = truth(at.operand, scope);
    return inner === undefined ? undefined : !inner;
  }
  if (ts.isBinaryExpression(at)) {
    const kind = at.operatorToken.kind;
    if (kind === ts.SyntaxKind.InstanceOfKeyword) {
      const value = valueOf(code(at.left, scope));
      if (value.kind !== "failure") return undefined;
      const name = ts.isPropertyAccessExpression(at.right) ? at.right.name.text : at.right.getText();
      return value.classes.includes(name);
    }
    if (kind === ts.SyntaxKind.AmpersandAmpersandToken || kind === ts.SyntaxKind.BarBarToken) {
      const decides = kind === ts.SyntaxKind.BarBarToken;
      const [left, right] = [truth(at.left, scope), truth(at.right, scope)];
      if (left === decides || right === decides) return decides;
      return left === undefined || right === undefined ? undefined : !decides;
    }
    const equal = [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(kind);
    const unequal = [ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(kind);
    if (!equal && !unequal) return undefined;
    const [left, right] = [constantOf(code(at.left, scope)), constantOf(code(at.right, scope))];
    if (left === undefined || right === undefined) return undefined;
    return equal ? left === right : left !== right;
  }
  const value = valueOf(code(at, scope));
  if (value.kind === "constant") return Boolean(value.value);
  return value.kind === "failure" ? true : undefined;
}

function isCallable(node: ts.Node | undefined): node is Callable {
  return (
    node !== undefined &&
    (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
    node.body !== undefined
  );
}

export function functionOf(from: Value, depth = 0): Callee | undefined {
  const value = from.kind === "code" ? valueOf(from) : from;
  if (value.kind !== "code" || depth > 6) return undefined;
  const { node, scope } = value;
  if (isCallable(node)) return { fn: node, scope };
  if (ts.isCallExpression(node)) {
    if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "bind") {
      return functionOf(code(node.expression.expression, scope), depth + 1);
    }
    const maker = functionOf(code(node.expression, scope), depth + 1);
    if (maker && isOwn(maker.fn)) {
      const made = returnsOf(maker.fn)[0];
      return made && functionOf(code(made, bind(maker, node.arguments.map((argument) => code(argument, scope)))), depth + 1);
    }
    const inner = node.arguments.map((argument) => functionOf(code(argument, scope), depth + 1)).filter((found) => found !== undefined);
    return inner.at(-1);
  }
  if (!ts.isIdentifier(node) && !ts.isPropertyAccessExpression(node)) return undefined;
  const declaration = declarationOf(ts.isIdentifier(node) ? node : node.name);
  if (isCallable(declaration)) return { fn: declaration, scope };
  if (!declaration || !ts.canHaveModifiers(declaration)) {
    return declaration && ts.isPropertyAssignment(declaration) ? functionOf(code(declaration.initializer, scope), depth + 1) : undefined;
  }
  return ts.isPropertyDeclaration(declaration) && declaration.initializer
    ? functionOf(code(declaration.initializer, scope), depth + 1)
    : undefined;
}

export function bind({ fn, scope }: Callee, args: Value[]): Scope {
  const inside = new Map(scope);
  fn.parameters.forEach((parameter, at) => {
    const given = args[at];
    if (parameter.dotDotDotToken) return;
    if (given) inside.set(parameter, given.kind === "code" ? valueOf(given) : given);
    else if (parameter.initializer) inside.set(parameter, valueOf(code(parameter.initializer, scope)));
  });
  return inside;
}

export function returnsOf(fn: ts.SignatureDeclaration & { body?: ts.Node }): ts.Expression[] {
  if (!fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body as ts.Expression];
  const found: ts.Expression[] = [];
  const step = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
    ts.forEachChild(node, step);
  };
  step(fn.body);
  return found;
}
