import { exampleOf } from "./example.ts";
import { singular } from "./words.ts";

export type Scalar = string | number | boolean;

export interface Shape {
  type: string;
  nullable?: boolean;
  optional?: boolean;
  about?: string;
  example?: unknown;
  options?: Scalar[];
  fields?: Record<string, Shape>;
  item?: Shape;
  least?: number;
  most?: number;
  notes?: string[];
}

export interface Row {
  name: string;
  type?: string;
  required?: true;
  about?: string;
  options?: Scalar[];
}

export function object(fields: Record<string, Shape> = {}): Shape {
  return { type: "object", fields };
}

export function list(item?: Shape): Shape {
  return { type: "array", item };
}

export function merge(one: Shape, other: Shape): Shape {
  if (one.type === "null") return { ...other, nullable: true };
  if (other.type === "null") return { ...one, nullable: true };
  if (one.type === "any") return { ...other, nullable: one.nullable || other.nullable };
  const merged: Shape = { ...one, nullable: one.nullable || other.nullable || undefined };
  if (one.type === "array" && other.type === "array") {
    merged.item = one.item && other.item ? merge(one.item, other.item) : (one.item ?? other.item);
  }
  if (one.type === other.type && one.options && other.options) {
    merged.options = [...new Set([...one.options, ...other.options])];
  } else if (one.type === other.type) delete merged.options;
  if (one.fields && other.fields) {
    merged.fields = {};
    for (const name of new Set([...Object.keys(one.fields), ...Object.keys(other.fields)])) {
      const mine = one.fields[name];
      const theirs = other.fields[name];
      merged.fields[name] =
        mine && theirs
          ? { ...merge(mine, theirs), optional: mine.optional || theirs.optional }
          : { ...(mine ?? theirs)!, optional: true };
    }
  }
  return merged;
}

export function put(shape: Shape, path: string[], value: Shape): void {
  const [name, ...rest] = path;
  shape.fields ??= {};
  const old = shape.fields[name!];
  if (rest.length === 0) {
    const isKnown = old && old.type !== "any";
    const isNarrower = old?.type === "string" && !old.options && (value.type === "integer" || value.type === "number");
    shape.fields[name!] = isKnown ? { ...old, type: isNarrower ? value.type : old.type, notes: value.notes ?? old.notes } : value;
  }
  else {
    const inner = old?.fields ? old : object();
    shape.fields[name!] = inner;
    put(inner, rest, value);
  }
}

export function find(shape: Shape | undefined, path: string): Shape | undefined {
  if (!shape || path === "") return shape;
  if (path.startsWith("[]")) return find(shape.item, path.slice(2).replace(/^\./, ""));
  const name = path.split(/\.|(?=\[\])/, 1)[0]!;
  return find(shape.fields?.[name], path.slice(name.length).replace(/^\./, ""));
}

export function label(shape: Shape): string | undefined {
  if (shape.type === "any") return undefined;
  const inner = shape.type === "array" && shape.item && shape.item.type !== "any" ? shape.item.type : undefined;
  const type = inner ? `array of ${inner}` : shape.type;
  return shape.nullable && type !== "null" ? `${type} or null` : type;
}

const UNITS: Record<string, string> = { integer: "", number: "", array: " items", file: " bytes", date: "", "date and time": "" };

function limits(shape: Shape): string | undefined {
  const unit = UNITS[shape.type] ?? " characters";
  const { least, most } = shape;
  const notEmpty = least === 1 && unit !== "";
  if (least !== undefined && least === most) return `Exactly ${least}${least === 1 ? unit.replace(/s$/, "") : unit}.`;
  if (least !== undefined && most !== undefined) return `Between ${least} and ${most}${unit}.`;
  if (notEmpty) return "Not empty.";
  if (least !== undefined) return `At least ${least}${unit}.`;
  return most === undefined ? undefined : `Up to ${most}${unit}.`;
}

export function aboutOf(shape: Shape): string | undefined {
  const text = [shape.about, limits(shape), ...(shape.notes ?? [])].filter(Boolean).join(" ");
  return text === "" ? undefined : text;
}

export function exampleFor(shape: Shape, name: string, parent = "", beside: string[] = []): unknown {
  if (shape.example !== undefined) return shape.example;
  if (shape.fields) {
    const names = Object.keys(shape.fields);
    return Object.fromEntries(names.map((key) => [key, exampleFor(shape.fields![key]!, key, name || parent, names)]));
  }
  if (shape.item) {
    const item = exampleFor(shape.item, singular(name), parent);
    return item === null ? [] : [item];
  }
  if (shape.type === "array") return [];
  if (shape.type === "object") return {};
  if (shape.type === "null") return null;
  if (shape.options?.length) return shape.options[0];
  const example = exampleOf(shape.type, name, parent, beside);
  if (typeof example !== "number") return example;
  return Math.max(Math.min(example, shape.most ?? example), shape.least ?? Number.NEGATIVE_INFINITY);
}

export function rows(shape: Shape, prefix = ""): Row[] {
  if (shape.item) return rows(shape.item, `${prefix}[]`);
  return Object.entries(shape.fields ?? {}).flatMap(([key, field]) => {
    const name = prefix === "" ? key : `${prefix}.${key}`;
    const row: Row = { name, type: label(field), about: aboutOf(field), options: field.options };
    if (!field.optional) row.required = true;
    return [row, ...rows(field, name)];
  });
}

export function hasFile(shape: Shape): boolean {
  return (
    shape.type === "file" || (shape.item !== undefined && hasFile(shape.item)) || Object.values(shape.fields ?? {}).some(hasFile)
  );
}
