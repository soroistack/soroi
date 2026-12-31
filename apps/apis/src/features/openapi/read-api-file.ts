import { TRPCError } from "@trpc/server";
import { fromOpenApi } from "~/features/openapi/from-openapi";

/** The description in an uploaded file: our own JSON as it is, OpenAPI 3 converted. */
export function readApiFile(text: string): unknown {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This file is not JSON. Save the OpenAPI file as JSON first.",
    });
  }
  if (json && typeof json === "object" && "swagger" in json)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This is Swagger 2. Convert it to OpenAPI 3 first.",
    });
  if (json && typeof json === "object" && "openapi" in json)
    return fromOpenApi(json);
  return json;
}
