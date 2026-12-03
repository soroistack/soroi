import type { RefToken, Token } from "~/features/formulas/tokens";
import type { ErrorCode } from "~/features/formulas/values";
import { tokenize } from "~/features/formulas/tokens";

export type Ast =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "bool"; v: boolean }
  | { t: "err"; code: ErrorCode }
  | { t: "ref"; ref: RefToken }
  | { t: "name"; name: string }
  | { t: "call"; name: string; args: Ast[] }
  | { t: "neg"; arg: Ast }
  | { t: "pct"; arg: Ast }
  | { t: "bin"; op: string; left: Ast; right: Ast };

// Binding power of the infix operators, like other spreadsheets: -2^2 is 4 and 2^3^2 is 64.
const INFIX: Record<string, number> = {
  "=": 1,
  "<>": 1,
  "<": 1,
  ">": 1,
  "<=": 1,
  ">=": 1,
  "&": 2,
  "+": 3,
  "-": 3,
  "*": 4,
  "/": 4,
  "^": 5,
};
const PREFIX = 6;
const POSTFIX = 7;

/** Parses a formula without its "=". Throws when the formula is not valid. */
export function parseFormula(source: string): Ast {
  const tokens = tokenize(source);
  let at = 0;

  const peek = (): Token | undefined => tokens[at];
  const isOp = (token: Token | undefined, op: string) =>
    token?.kind === "op" && token.op === op;

  function expect(op: string) {
    if (!isOp(peek(), op)) throw new Error(`Expected "${op}"`);
    at++;
  }

  function primary(): Ast {
    const token = tokens[at++];
    if (!token) throw new Error("The formula ends too early");
    switch (token.kind) {
      case "num":
        return { t: "num", v: token.value };
      case "str":
        return { t: "str", v: token.value };
      case "bool":
        return { t: "bool", v: token.value };
      case "err":
        return { t: "err", code: token.code };
      case "ref":
        return { t: "ref", ref: token };
      case "name":
        return { t: "name", name: token.name };
      case "func": {
        expect("(");
        const args: Ast[] = [];
        if (!isOp(peek(), ")")) {
          for (;;) {
            // An empty argument, like IF(A1,,2), counts as an empty value.
            if (isOp(peek(), ",") || isOp(peek(), ")"))
              args.push({ t: "str", v: "" });
            else args.push(expression(0));
            if (isOp(peek(), ",")) {
              at++;
              continue;
            }
            break;
          }
        }
        expect(")");
        return { t: "call", name: token.name, args };
      }
      case "op":
        if (token.op === "(") {
          const inner = expression(0);
          expect(")");
          return inner;
        }
        if (token.op === "-") return { t: "neg", arg: expression(PREFIX) };
        if (token.op === "+") return expression(PREFIX);
        throw new Error(`Unexpected "${token.op}"`);
    }
  }

  function expression(min: number): Ast {
    let left = primary();
    for (;;) {
      const token = peek();
      if (token?.kind !== "op") break;
      if (token.op === "%") {
        if (POSTFIX < min) break;
        at++;
        left = { t: "pct", arg: left };
        continue;
      }
      const power = INFIX[token.op];
      if (power === undefined || power <= min) break;
      at++;
      left = { t: "bin", op: token.op, left, right: expression(power) };
    }
    return left;
  }

  const ast = expression(0);
  if (at < tokens.length) throw new Error("Text after the end of the formula");
  return ast;
}
