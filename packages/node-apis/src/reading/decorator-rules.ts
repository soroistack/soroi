import ts from "typescript";
import { applyRule } from "./rules.ts";
import { list, type Shape } from "./shape.ts";
import { typeShape } from "./type-shape.ts";
import { checker } from "./project.ts";
import { code } from "./values.ts";

const RULES: Record<string, string> = {
  IsEmail: "email",
  IsUUID: "uuid",
  IsUrl: "url",
  IsInt: "int",
  IsDateString: "datetime",
  IsISO8601: "datetime",
  IsPositive: "positive",
  IsNotEmpty: "nonempty",
  ArrayNotEmpty: "nonempty",
  Min: "min",
  Max: "max",
  MinLength: "min",
  MaxLength: "max",
  ArrayMinSize: "min",
  ArrayMaxSize: "max",
  IsIn: "oneOf",
};

export function decoratorsOf(node: ts.Node): { name: string; args: readonly ts.Expression[] }[] {
  if (!ts.canHaveDecorators(node)) return [];
  return (ts.getDecorators(node) ?? []).map(({ expression }) => {
    const call = ts.isCallExpression(expression) ? expression : undefined;
    return { name: (call?.expression ?? expression).getText(), args: call?.arguments ?? [] };
  });
}

export function withDecorators(shape: Shape, declaration: ts.PropertyDeclaration): Shape | undefined {
  let result = shape;
  for (const { name, args } of decoratorsOf(declaration)) {
    const codes = args.map((argument) => code(argument));
    if (name === "Exclude") return undefined;
    if (name === "IsOptional") result.optional = true;
    if (name === "Length" || name === "ArrayLength") {
      if (codes[0]) applyRule(result, "min", [codes[0]]);
      if (codes[1]) applyRule(result, "max", [codes[1]]);
    }
    if (name === "IsEnum" && args[0]) {
      const values = checker.getTypeAtLocation(args[0]);
      const options = checker.getPropertiesOfType(values).flatMap((value) => typeShape(checker.getTypeOfSymbol(value)).options ?? []);
      if (options.length > 0) result.options = options;
    }
    if (name === "IsNumber" && args.length === 0) result.type = "number";
    const rule = RULES[name];
    if (!rule) continue;
    const isEach = shape.type === "array" && !name.startsWith("Array") && args.some((argument) => /each:\s*true/.test(argument.getText()));
    if (isEach && shape.item) result = { ...result, ...list(applyRule({ ...shape.item }, rule, codes)) };
    else applyRule(result, rule, codes);
  }
  return result;
}
