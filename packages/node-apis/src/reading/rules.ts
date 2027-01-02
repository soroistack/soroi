import type { Scalar, Shape } from "./shape.ts";
import { type Code, constantOf, valueOf } from "./values.ts";
import ts from "typescript";

const TYPES: Record<string, string> = {
  int: "integer",
  integer: "integer",
  int32: "integer",
  email: "email",
  uuid: "uuid",
  guid: "uuid",
  uuidv4: "uuid",
  uuidv7: "uuid",
  url: "url",
  uri: "url",
  httpUrl: "url",
  ulid: "ulid",
  datetime: "date and time",
  isoTimestamp: "date and time",
  "date-time": "date and time",
  isoDate: "date",
  time: "time",
  binary: "file",
};

function numberIn(args: Code[]): number | undefined {
  const value = args[0] && constantOf(args[0]);
  return typeof value === "number" ? value : undefined;
}

function textIn(args: Code[]): string | undefined {
  const value = args[0] && constantOf(args[0]);
  return typeof value === "string" ? value : undefined;
}

export function scalars(from: Code): Scalar[] {
  const value = valueOf(from);
  if (value.kind !== "code" || !ts.isArrayLiteralExpression(value.node)) return [];
  const { elements } = value.node;
  return elements.map((element) => constantOf({ ...value, node: element })).filter((found) => found !== undefined && found !== null);
}

export function applyRule(shape: Shape, name: string, args: Code[]): Shape {
  const type = TYPES[name];
  if (type) {
    shape.type = type;
    return shape;
  }
  const number = numberIn(args);
  switch (name) {
    case "min":
    case "gte":
    case "minLength":
    case "minValue":
    case "minimum":
    case "minItems":
      shape.least = number;
      break;
    case "max":
    case "lte":
    case "maxLength":
    case "maxValue":
    case "maximum":
    case "maxItems":
      shape.most = number;
      break;
    case "length":
      shape.least = number;
      shape.most = number;
      break;
    case "gt":
    case "moreThan":
    case "greater":
    case "exclusiveMinimum":
      if (shape.type === "integer" && number !== undefined) shape.least = number + 1;
      else if (number !== undefined) note(shape, `More than ${number}.`);
      break;
    case "lt":
    case "lessThan":
    case "less":
    case "exclusiveMaximum":
      if (shape.type === "integer" && number !== undefined) shape.most = number - 1;
      else if (number !== undefined) note(shape, `Less than ${number}.`);
      break;
    case "positive":
      if (shape.type === "integer") shape.least = 1;
      else note(shape, "More than 0.");
      break;
    case "nonnegative":
      shape.least = 0;
      break;
    case "nonempty":
    case "nonEmpty":
      shape.least = 1;
      break;
    case "multipleOf":
      if (number !== undefined) note(shape, `In steps of ${number}.`);
      break;
    case "startsWith":
      if (textIn(args)) note(shape, `Starts with ${textIn(args)}.`);
      break;
    case "describe":
    case "description":
      shape.about = textIn(args) ?? shape.about;
      break;
    case "example":
      shape.example = (args[0] && constantOf(args[0])) ?? shape.example;
      break;
    case "oneOf":
    case "valid":
    case "enum":
      if (args[0]) shape.options = optionsIn(args);
      break;
    case "default":
    case "prefault":
      byDefault(shape, args[0]);
      break;
    case "optional":
      shape.optional = true;
      break;
    case "nullable":
      shape.nullable = true;
      break;
    case "nullish":
      shape.nullable = true;
      shape.optional = true;
      break;
  }
  return shape;
}

function optionsIn(args: Code[]): Scalar[] {
  const all = scalars(args[0]!);
  return all.length > 0 ? all : args.map(constantOf).filter((value) => value !== undefined && value !== null);
}

function byDefault(shape: Shape, from: Code | undefined): void {
  shape.optional = true;
  const value = from && constantOf(from);
  if (value !== undefined && value !== null && value !== "") note(shape, `Default: ${value}.`);
}

export function note(shape: Shape, text: string): void {
  shape.notes = [...(shape.notes ?? []), text];
}
