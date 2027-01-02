import ts from "typescript";
import { aboutIn } from "./comments.ts";
import { checker } from "./project.ts";
import { applyRule, scalars } from "./rules.ts";
import { list, merge, object, type Shape } from "./shape.ts";
import { numberFor, typeShape } from "./type-shape.ts";
import { type Code, code, constantOf, functionOf, importOf, nameOf, propertyOf, returnsOf, valueOf } from "./values.ts";

type Library = "zod" | "joi" | "yup" | "valibot" | "typebox";

const LIBRARIES: [RegExp, Library][] = [
  [/^(zod|@hono\/zod-openapi)(\/|$)/, "zod"],
  [/^(joi|@hapi\/joi)$/, "joi"],
  [/^yup$/, "yup"],
  [/^valibot$/, "valibot"],
  [/^(typebox|@sinclair\/typebox)$/, "typebox"],
];
const WHOLE_LIBRARY = new Set(["default", "z", "Joi", "Type", "*"]);
const MADE: Record<string, string> = {
  string: "string",
  uuid: "uuid",
  guid: "uuid",
  email: "email",
  url: "url",
  httpUrl: "url",
  ulid: "ulid",
  bigint: "integer",
  integer: "integer",
  int: "integer",
  boolean: "boolean",
  bool: "boolean",
  stringbool: "boolean",
  date: "date and time",
  datetime: "date and time",
  time: "time",
  null: "null",
  file: "file",
  blob: "file",
};
const TEXTS = new Set(["nanoid", "cuid", "cuid2", "jwt", "emoji", "base64", "ipv4", "ipv6", "e164", "templateLiteral"]);

interface Made {
  library: Library;
  path: string[];
}

function madeBy(node: ts.Expression): Made | undefined {
  const path: string[] = [];
  let at = node;
  while (ts.isPropertyAccessExpression(at)) {
    path.unshift(at.name.text);
    at = at.expression;
  }
  if (!ts.isIdentifier(at)) return undefined;
  const from = importOf(at);
  const library = from && LIBRARIES.find(([pattern]) => pattern.test(from.module))?.[1];
  if (!library) return undefined;
  return { library, path: WHOLE_LIBRARY.has(from.name) ? path : [from.name, ...path] };
}

export function schemaShape(from: Code): Shape | undefined {
  return written(from) ?? inferred(from.node);
}

function inferred(node: ts.Expression): Shape | undefined {
  const type = checker.getTypeAtLocation(node);
  const at = (owner: ts.Type, name: string) => {
    const property = checker.getPropertyOfType(owner, name);
    return property && checker.getNonNullableType(checker.getTypeOfSymbol(property));
  };
  const standard = at(type, "~standard");
  const types = standard && at(standard, "types");
  const input = types && at(types, "input");
  return input && typeShape(input);
}

function written(from: Code): Shape | undefined {
  const value = valueOf(from);
  if (value.kind !== "code") return undefined;
  const { node, scope } = value;
  const into = (inner: ts.Expression) => code(inner, scope);
  if (ts.isObjectLiteralExpression(node)) return jsonShape(value);
  if (ts.isPropertyAccessExpression(node)) {
    const made = madeBy(node);
    if (made) return undefined;
    const names = [node.name.text];
    let at = node.expression;
    while (ts.isPropertyAccessExpression(at) && ["shape", "fields", "entries", "properties"].includes(at.name.text)) at = at.expression;
    return written(into(at))?.fields?.[names[0]!];
  }
  if (!ts.isCallExpression(node)) return undefined;
  const args = node.arguments.map(into);
  const made = madeBy(node.expression);
  if (made) return create(made, args);
  if (!ts.isPropertyAccessExpression(node.expression)) {
    const maker = functionOf(into(node.expression));
    const result = maker && returnsOf(maker.fn)[0];
    return result && written(code(result, maker.scope));
  }
  const receiver = written(into(node.expression.expression));
  return receiver && modify({ ...receiver }, node.expression.name.text, args, node.expression.expression);
}

function libraryOf(node: ts.Expression): Library | undefined {
  let at = node;
  for (;;) {
    const made = madeBy(at);
    if (made) return made.library;
    if (ts.isCallExpression(at) || ts.isPropertyAccessExpression(at)) at = at.expression;
    else return undefined;
  }
}

function inner(from: Code | undefined): Shape {
  return (from && schemaShape(from)) ?? { type: "any" };
}

function create({ library, path }: Made, args: Code[]): Shape | undefined {
  const isOptional = library === "joi" || library === "yup";
  const shape = base(path.at(-1)!, args, library);
  if (!shape) return undefined;
  const made: Shape = isOptional ? { ...shape, optional: true } : shape;
  return library === "typebox" ? withOptions(made, args) : made;
}

function base(name: string, args: Code[], library: Library): Shape | undefined {
  const known = name.toLowerCase();
  if (MADE[known]) return { type: MADE[known]! };
  if (TEXTS.has(known)) return { type: "string" };
  switch (known) {
    case "number":
    case "float32":
    case "float64":
      return { type: "number" };
    case "any":
    case "unknown":
    case "mixed":
    case "custom":
    case "never":
      return { type: "any" };
    case "literal": {
      const value = args[0] && constantOf(args[0]);
      if (value === undefined || value === null) return { type: "any" };
      return { type: typeof value, options: [value] };
    }
    case "enum":
    case "nativeenum":
    case "picklist":
    case "enum_":
      return choices(args[0]);
    case "object":
    case "strictobject":
    case "looseobject":
    case "interface":
      return objectOf(args[0]);
    case "array":
      return list(args[0] ? inner(args[0]) : undefined);
    case "set":
      return list(inner(args[0]));
    case "tuple":
    case "map":
      return { type: "array" };
    case "record":
      return object();
    case "union":
    case "discriminatedunion":
    case "variant":
    case "xor": {
      const last = args.at(known === "union" || known === "xor" ? 0 : 1);
      return several(last).reduce<Shape | undefined>((all, shape) => (all ? merge(all, shape) : shape), undefined);
    }
    case "intersection":
    case "intersect":
    case "composite": {
      const all = args.length > 1 ? args.map(inner) : several(args[0]);
      return object(Object.assign({}, ...all.map((shape) => shape.fields ?? {})));
    }
    case "optional":
    case "exactoptional":
      return withDefault({ ...inner(args[0]), optional: true }, args[1], library);
    case "nullable":
      return withDefault({ ...inner(args[0]), nullable: true }, args[1], library);
    case "nullish":
      return withDefault({ ...inner(args[0]), nullable: true, optional: true }, args[1], library);
    case "partial":
      return changeFields(inner(args[0]), undefined, true);
    case "pick":
    case "omit":
      return choose(inner(args[0]), names(args[1]), known === "pick");
    case "lazy": {
      const maker = args[0] && functionOf(args[0]);
      const result = maker && returnsOf(maker.fn)[0];
      return result ? { type: inner(code(result, maker.scope)).type } : undefined;
    }
    case "preprocess":
      return inner(args[1]);
    case "instanceof":
      return { type: args[0]?.node.getText() === "File" ? "file" : "any" };
    case "pipe":
      return piped(inner(args[0]), args.slice(1));
    default:
      return undefined;
  }
}

function withDefault(shape: Shape, value: Code | undefined, library: Library): Shape {
  return value && library === "valibot" ? applyRule(shape, "default", [value]) : shape;
}

function piped(shape: Shape, steps: Code[]): Shape {
  const result = { ...shape };
  for (const step of steps) {
    if (!ts.isCallExpression(step.node)) continue;
    const name = madeBy(step.node.expression)?.path.at(-1);
    if (name) applyRule(result, name, step.node.arguments.map((argument) => code(argument, step.scope)));
  }
  return result;
}

function several(from: Code | undefined): Shape[] {
  const value = from && valueOf(from);
  if (value?.kind !== "code" || !ts.isArrayLiteralExpression(value.node)) return [];
  return value.node.elements.map((element) => inner(code(element, value.scope)));
}

function choices(from: Code | undefined): Shape {
  if (!from) return { type: "string" };
  const written = scalars(from);
  if (written.length > 0) return { type: typeof written[0], options: written };
  const type = checker.getTypeAtLocation(from.node);
  const item = checker.getIndexTypeOfType(type, ts.IndexKind.Number);
  if (item) return typeShape(item);
  return checker
    .getPropertiesOfType(type)
    .map((property) => typeShape(checker.getTypeOfSymbol(property)))
    .reduce(merge, { type: "any" });
}

function objectOf(from: Code | undefined): Shape {
  const value = from && valueOf(from);
  if (value?.kind !== "code" || !ts.isObjectLiteralExpression(value.node)) return object();
  const fields: Record<string, Shape> = {};
  for (const property of value.node.properties) {
    if (ts.isSpreadAssignment(property)) {
      const spread = objectOf(code(property.expression, value.scope));
      const base = written(code(property.expression, value.scope));
      Object.assign(fields, spread.fields, base?.fields);
      continue;
    }
    const name = nameOf(property.name, value.scope);
    const field = ts.isPropertyAssignment(property) ? property.initializer : ts.isShorthandPropertyAssignment(property) ? property.name : undefined;
    if (!name || !field) continue;
    const shape = { ...inner(code(field, value.scope)) };
    shape.about = aboutIn(property) ?? shape.about;
    fields[name] = shape.type === "number" && shape.options === undefined && isCoerced(field) ? { ...shape, ...numberFor(name) } : shape;
  }
  return object(fields);
}

function isCoerced(node: ts.Expression): boolean {
  return /\bcoerce\b/.test(node.getText());
}

function names(from: Code | undefined): string[] {
  const value = from && valueOf(from);
  if (value?.kind !== "code") return [];
  if (ts.isObjectLiteralExpression(value.node)) {
    return value.node.properties.map((property) => nameOf(property.name, value.scope)).filter((name) => name !== undefined);
  }
  return scalars(value).map(String);
}

function choose(shape: Shape, listed: string[], keep: boolean): Shape {
  const entries = Object.entries(shape.fields ?? {}).filter(([name]) => listed.includes(name) === keep);
  return { ...shape, fields: Object.fromEntries(entries) };
}

function changeFields(shape: Shape, listed: string[] | undefined, optional: boolean): Shape {
  const entries = Object.entries(shape.fields ?? {}).map(([name, field]) => {
    return [name, !listed || listed.includes(name) ? { ...field, optional } : field] as const;
  });
  return { ...shape, fields: Object.fromEntries(entries) };
}

function modify(shape: Shape, name: string, args: Code[], receiver: ts.Expression): Shape {
  const isZod = libraryOf(receiver) === "zod" || libraryOf(receiver) === undefined;
  switch (name) {
    case "extend":
    case "safeExtend":
    case "keys":
    case "shape":
    case "concat":
      return { ...shape, fields: { ...shape.fields, ...objectOf(args[0]).fields, ...(name === "concat" ? inner(args[0]).fields : {}) } };
    case "merge":
    case "and":
      return { ...shape, fields: { ...shape.fields, ...inner(args[0]).fields } };
    case "pick":
    case "omit":
      return choose(shape, names(args[0]), name === "pick");
    case "partial":
      return changeFields(shape, args[0] && names(args[0]), true);
    case "required":
      if (isZod && shape.fields) return changeFields(shape, args[0] && names(args[0]), false);
      return { ...shape, optional: false };
    case "array":
      return list(shape);
    case "items":
    case "of":
      return { ...shape, item: inner(args[0]) };
    case "or":
      return merge(shape, inner(args[0]));
    case "unwrap":
      return shape.item ?? { ...shape, optional: false, nullable: false };
    case "allow":
      return args.some((argument) => constantOf(argument) === null) ? { ...shape, nullable: true } : shape;
    case "iso":
      return { ...shape, type: "date and time" };
    case "check":
      return piped(shape, args);
    case "pipe":
      return shape;
    case "meta":
    case "openapi":
      return args[0] ? withOptions(shape, [args[0]]) : shape;
    default:
      return applyRule(shape, name, args);
  }
}

const KEYWORDS = [
  "description",
  "example",
  "format",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minItems",
  "maxItems",
  "multipleOf",
  "enum",
  "default",
];

function withOptions(shape: Shape, args: Code[]): Shape {
  const value = args.at(-1) && valueOf(args.at(-1)!);
  if (value?.kind !== "code" || !ts.isObjectLiteralExpression(value.node)) return shape;
  const result = { ...shape };
  for (const keyword of KEYWORDS) {
    const given = propertyOf(value.node, keyword);
    if (!given) continue;
    const from = code(given, value.scope);
    if (keyword !== "format") applyRule(result, keyword, [from]);
    else applyRule(result, String(constantOf(from)), []);
  }
  const examples = propertyOf(value.node, "examples");
  if (examples) result.example = scalars(code(examples, value.scope))[0] ?? result.example;
  return result;
}

function jsonShape(from: Code): Shape | undefined {
  const at = (name: string) => {
    const found = propertyOf(from.node, name);
    return found && code(found, from.scope);
  };
  const any = at("anyOf") ?? at("oneOf");
  if (any) return several(any).reduce<Shape | undefined>((all, shape) => (all ? merge(all, shape) : shape), undefined);
  const all = at("allOf");
  if (all) return object(Object.assign({}, ...several(all).map((shape) => shape.fields ?? {})));
  const type = at("type");
  const properties = at("properties");
  if (!type && !properties && !at("enum")) return undefined;
  const types = type ? (scalars(type).length > 0 ? scalars(type) : [constantOf(type)]) : [properties ? "object" : "string"];
  const shape: Shape = { type: String(types.find((name) => name !== "null")) };
  if (types.includes("null")) shape.nullable = true;
  if (properties) {
    const required = at("required");
    const needed = required ? scalars(required) : [];
    const fields = objectOf(properties).fields ?? {};
    shape.fields = Object.fromEntries(
      Object.entries(fields).map(([name, field]) => [name, needed.includes(name) ? field : { ...field, optional: true }]),
    );
  }
  const items = at("items");
  if (items) shape.item = inner(items);
  return withOptions(shape, [from]);
}
