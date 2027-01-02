import ts from "typescript";
import { aboutIn } from "./comments.ts";
import { checker } from "./project.ts";
import { list, merge, object, type Shape } from "./shape.ts";
import { counted, numberFor, typeShape } from "./type-shape.ts";
import { bare, type Code, code, constantOf, declarationOf, isEither, nameOf, truth, type Value, valueOf } from "./values.ts";

export function writtenShape(from: Code, name = ""): Shape {
  const value = valueOf(from);
  if (isNamed(from, value)) return typed(from.node, name);
  if (value.kind !== "code") return constantShape(value, name) ?? typed(from.node, name);
  const { node, scope } = value;
  if (ts.isObjectLiteralExpression(node)) return objectWritten(node, value);
  if (ts.isArrayLiteralExpression(node)) {
    const items = node.elements.map((element) => writtenShape(code(element, scope), name));
    return items.length === 0 ? typed(node, name) : list(items.reduce(merge));
  }
  if (ts.isConditionalExpression(node)) {
    const test = truth(node.condition, scope);
    if (test !== undefined) return writtenShape(code(test ? node.whenTrue : node.whenFalse, scope), name);
    return merge(writtenShape(code(node.whenTrue, scope), name), writtenShape(code(node.whenFalse, scope), name));
  }
  if (ts.isBinaryExpression(node) && isEither(node)) {
    const type = typed(node, name);
    const example = constantOf(code(node.left, scope));
    return example === undefined || example === null ? type : { ...type, example };
  }
  const shape = constantShape(value, name) ?? typed(node, name);
  return shape.type === "any" && node !== from.node ? typed(from.node, name) : shape;
}

function isNamed({ node }: Code, value: Value): boolean {
  const at = bare(node);
  if (!ts.isIdentifier(at) || value.kind !== "code" || value.node === at) return false;
  const declaration = declarationOf(at);
  const isTyped = declaration !== undefined && ts.isVariableDeclaration(declaration) && declaration.type !== undefined;
  return isTyped || ts.isArrayLiteralExpression(value.node);
}

function constantShape(value: Value, name: string): Shape | undefined {
  const example = constantOf(value);
  if (example === undefined) return undefined;
  if (example === null) return { type: "null" };
  if (typeof example === "number") return { ...numberFor(name), example };
  return { type: typeof example, example };
}

export function typed(node: ts.Expression, name = ""): Shape {
  const type = checker.getTypeAtLocation(node);
  return typeShape(checker.getAwaitedType(type) ?? type, name);
}

function objectWritten(node: ts.ObjectLiteralExpression, { scope }: Code): Shape {
  const fields: Record<string, Shape> = {};
  for (const property of node.properties) {
    if (ts.isSpreadAssignment(property)) {
      const spread = writtenShape(code(property.expression, scope));
      for (const [name, field] of Object.entries(spread.fields ?? {})) fields[name] = field;
      continue;
    }
    const name = nameOf(property.name, scope);
    if (name === undefined) continue;
    if (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) {
      const given = ts.isPropertyAssignment(property) ? property.initializer : property.name;
      const type = checker.getTypeAtLocation(given);
      if (type.flags & ts.TypeFlags.Undefined || type.getCallSignatures().length > 0) continue;
      const shape = { ...writtenShape(code(given, scope), name) };
      if (type.isUnion() && type.types.some((part) => part.flags & ts.TypeFlags.Undefined)) shape.optional = true;
      shape.about = aboutIn(property) ?? shape.about;
      fields[name] = shape;
    }
  }
  return object(counted(fields));
}
