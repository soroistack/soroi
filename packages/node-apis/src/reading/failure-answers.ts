import { STATUS_CODES } from "node:http";
import { object, type Shape } from "./shape.ts";
import { constantOf, type Failure } from "./values.ts";
import type { Answer, Framework } from "./walk.ts";

function text(value: string | number): Shape {
  return { type: typeof value === "number" ? "integer" : "string", example: value };
}

const FAILED: Record<Framework["name"], (status: number, failure: Failure) => Partial<Answer>> = {
  express: (_, { message }) => ({ about: message }),
  fastify: (status, { message, fields }) => {
    const code = fields.code && constantOf(fields.code);
    return {
      shape: object({
        statusCode: text(status),
        ...(typeof code === "string" ? { code: text(code) } : {}),
        error: text(STATUS_CODES[status]!),
        message: text(message ?? STATUS_CODES[status]!),
      }),
    };
  },
  hono: (_, { message }) => (message ? { shape: text(message) } : {}),
  nest: (_, { body }) => ({ shape: body }),
  next: () => ({}),
};

export function failedIn(name: Framework["name"]): Framework["failed"] {
  return (failure) => {
    const { status } = failure;
    const isKnown = status !== undefined && status >= 400 && status < 500 && STATUS_CODES[status] !== undefined;
    if (!isKnown || name === "next") return undefined;
    if (name === "hono" && !failure.classes.includes("HTTPException")) return undefined;
    if (name === "nest" && !failure.body) return undefined;
    return { status, sure: true, ...FAILED[name](status, failure) };
  };
}

export function invalidIn(name: Framework["name"], field: string): Answer {
  const wrong = `${field || "email"}`;
  if (name === "nest") {
    const message: Shape = { type: "array", example: [`${wrong} should not be empty`] };
    return { status: 400, sure: true, shape: object({ message, error: text("Bad Request"), statusCode: text(400) }) };
  }
  return {
    status: 400,
    sure: true,
    shape: object({
      statusCode: text(400),
      code: text("FST_ERR_VALIDATION"),
      error: text("Bad Request"),
      message: text(`body must have required property '${wrong}'`),
    }),
  };
}
