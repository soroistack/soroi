import ts from "typescript";
import { aboutIn } from "./comments.ts";
import { withDecorators } from "./decorator-rules.ts";
import { checker, isOwn } from "./project.ts";
import { list, merge, object, type Scalar, type Shape } from "./shape.ts";
import { snake } from "./words.ts";

const WHOLE = /(^|_)(id|count|quantity|qty|page|limit|size|stock|year|age|position|index|offset|days|hours|minutes|seconds|pages|items)$/;
const FILES = /^(Buffer|Uint8Array|ArrayBuffer|Blob|File|Readable|ReadStream|ReadableStream|MultipartFile)$/;
const ISSUE = { code: "invalid_type", path: ["email"], message: "Invalid input" };

export function numberFor(name: string): Shape {
  return { type: WHOLE.test(snake(name)) ? "integer" : "number" };
}

export function typeShape(type: ts.Type, name = "", open: ts.Type[] = []): Shape {
  const { flags } = type;
  if (flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never | ts.TypeFlags.TypeParameter)) return { type: "any" };
  if (flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void)) return { type: "null" };
  if (type.isStringLiteral()) return { type: "string", options: [type.value] };
  if (type.isNumberLiteral()) return { type: "number", options: [type.value] };
  if (flags & ts.TypeFlags.StringLike) return { type: "string" };
  if (flags & ts.TypeFlags.NumberLike) return numberFor(name);
  if (flags & ts.TypeFlags.BigIntLike) return { type: "integer" };
  if (flags & ts.TypeFlags.BooleanLike) return { type: "boolean" };
  if (type.isUnion()) return unionShape(type, name, open);
  if (type.isIntersection()) {
    const plain = type.types.find((part) => part.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike));
    if (plain) return typeShape(plain, name, open);
  }
  if (open.includes(type) || open.length > 7) return { type: "object" };
  const within = [...open, type];
  if (checker.isArrayType(type) || checker.isTupleType(type)) {
    const [item] = checker.getTypeArguments(type as ts.TypeReference);
    return list(item && typeShape(item, name, within));
  }
  return objectShape(type, name, within);
}

function unionShape(type: ts.UnionType, name: string, open: ts.Type[]): Shape {
  const nothing = ts.TypeFlags.Null;
  const missing = ts.TypeFlags.Undefined | ts.TypeFlags.Void;
  const parts = type.types.filter((part) => !(part.flags & (nothing | missing)));
  const nullable = type.types.some((part) => part.flags & nothing) || undefined;
  if (parts.length === 0) return { type: "null" };
  if (parts.every((part) => part.flags & ts.TypeFlags.BooleanLike)) return { type: "boolean", nullable };
  if (parts.every((part) => part.isStringLiteral() || part.isNumberLiteral())) {
    const options = parts.map((part) => (part as ts.LiteralType).value as Scalar);
    return { type: typeof options[0] === "number" ? "number" : "string", nullable, options };
  }
  const shape = parts.map((part) => typeShape(part, name, open)).reduce(merge);
  return nullable ? { ...shape, nullable } : shape;
}

function objectShape(type: ts.Type, name: string, open: ts.Type[]): Shape {
  const named = type.getSymbol()?.name ?? "";
  if (named === "Date") return { type: "date and time" };
  if (["Decimal", "ObjectId"].includes(named)) return { type: "string", example: named === "Decimal" ? "42.50" : undefined };
  if (FILES.test(named)) return { type: "file" };
  if (/^(Map|Set|WeakMap|RegExp)$/.test(named)) return object();
  if (/^\$?Zod(Raw)?Issue/.test(named)) return { type: "object", example: ISSUE };
  const json = checker.getPropertyOfType(type, "toJSON");
  const signature = json && checker.getTypeOfSymbol(json).getCallSignatures()[0];
  if (signature) return typeShape(checker.getReturnTypeOfSignature(signature), name, open);
  if (type.getCallSignatures().length > 0) return { type: "any" };
  const fields: Record<string, Shape> = {};
  for (const property of checker.getPropertiesOfType(type)) {
    const shape = propertyShape(property, open);
    if (shape) fields[property.name] = shape;
  }
  return object(counted(fields));
}

export function counted(fields: Record<string, Shape>): Record<string, Shape> {
  const { total } = fields;
  const isPaged = ["page", "limit", "pageSize", "perPage", "nextCursor"].some((name) => name in fields);
  return total?.type === "number" && isPaged ? { ...fields, total: { ...total, type: "integer" } } : fields;
}

function propertyShape(property: ts.Symbol, open: ts.Type[]): Shape | undefined {
  if (/^(__|\$|_)/.test(property.name) && property.name !== "_id") return undefined;
  const type = checker.getTypeOfSymbol(property);
  const some = checker.getNonNullableType(type);
  if (some.getCallSignatures().length > 0 || some.flags & ts.TypeFlags.Never) return undefined;
  const declaration = property.valueDeclaration ?? property.declarations?.[0];
  const isOptional =
    (property.flags & ts.SymbolFlags.Optional) !== 0 ||
    (type.isUnion() && type.types.some((part) => part.flags & ts.TypeFlags.Undefined));
  const shape: Shape = { ...typeShape(type, property.name, open) };
  if (isOptional) shape.optional = true;
  if (!declaration || !isOwn(declaration)) return shape;
  shape.about = aboutIn(declaration) ?? shape.about;
  return ts.isPropertyDeclaration(declaration) ? withDecorators(shape, declaration) : shape;
}
