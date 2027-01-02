import type { RequestHandler } from "express";
import type { ZodType } from "zod";

export function validate(part: "body" | "query", schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      res.status(422).json({ message: "Some fields are wrong.", issues: result.error.issues });
      return;
    }
    res.locals[part] = result.data;
    next();
  };
}
