export const HETZNER_ERROR_CODES = [
  "json_error",
  "unauthorized",
  "forbidden",
  "maintenance",
  "resource_limit_exceeded",
  "not_found",
  "method_not_allowed",
  "uniqueness_error",
  "conflict",
  "deprecated_api_endpoint",
  "resource_unavailable",
  "invalid_input",
  "service_error",
  "unsupported_error",
  "locked",
  "protected",
  "rate_limit_exceeded",
  "server_error",
  "bad_gateway",
  "unavailable",
  "timeout",
] as const;

export type HetznerErrorCode = (typeof HETZNER_ERROR_CODES)[number] | "unknown";

export interface HetznerFieldError {
  name: string;
  messages: string[];
}

export type HetznerFailure =
  | {
      kind: "api";
      status: number;
      code: HetznerErrorCode;
      // The code exactly as Hetzner sent it, also when it is not in HETZNER_ERROR_CODES.
      hetznerCode: string;
      message: string;
      fields: HetznerFieldError[];
      details: unknown;
      method: string;
      path: string;
    }
  | { kind: "network"; message: string; method: string; path: string }
  | { kind: "invalid_response"; status: number; method: string; path: string };

export type HetznerError = Error & { cause: HetznerFailure };

export function createHetznerError(failure: HetznerFailure): HetznerError {
  const error = new Error(describeFailure(failure), { cause: failure });
  return Object.assign(error, { name: "HetznerError", cause: failure });
}

export function isHetznerError(error: unknown): error is HetznerError {
  return (
    error instanceof Error &&
    error.name === "HetznerError" &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "kind" in error.cause
  );
}

export function hasHetznerCode(error: unknown, code: HetznerErrorCode) {
  return (
    isHetznerError(error) &&
    error.cause.kind === "api" &&
    error.cause.code === code
  );
}

export function isHetznerOutage(error: unknown) {
  if (!isHetznerError(error)) return false;
  const failure = error.cause;
  return (
    failure.kind === "network" ||
    (failure.kind === "api" && failure.status >= 500)
  );
}

// A missing resource is an expected result for get calls, so it becomes null. Other errors still throw.
export async function catchNotFound<T>(load: () => Promise<T>) {
  try {
    return await load();
  } catch (error) {
    if (hasHetznerCode(error, "not_found")) return null;
    throw error;
  }
}

// Maps a non-2xx response body to a failure. Bodies that are not Hetzner error JSON get code "unknown".
export function failureFromResponse(input: {
  status: number;
  body: unknown;
  method: string;
  path: string;
}): HetznerFailure {
  const parsed = parseErrorBody(input.body);
  const hetznerCode = parsed?.code ?? "unknown";
  return {
    kind: "api",
    status: input.status,
    code: toErrorCode(hetznerCode),
    hetznerCode,
    message: parsed?.message ?? `HTTP ${input.status}`,
    fields: parseFields(parsed?.details),
    details: parsed?.details ?? null,
    method: input.method,
    path: input.path,
  };
}

function describeFailure(failure: HetznerFailure) {
  const where = `${failure.method.toUpperCase()} ${failure.path}`;
  switch (failure.kind) {
    case "api":
      return `Cloud API ${failure.status} ${failure.hetznerCode} on ${where}: ${failure.message}`;
    case "network":
      return `Cloud API request failed on ${where}: ${failure.message}`;
    case "invalid_response":
      return `Cloud API returned an unreadable response (${failure.status}) on ${where}`;
  }
}

function toErrorCode(code: string): HetznerErrorCode {
  return HETZNER_ERROR_CODES.find((known) => known === code) ?? "unknown";
}

function parseErrorBody(body: unknown) {
  if (!isRecord(body) || !isRecord(body.error)) return null;
  const { code, message, details } = body.error;
  if (typeof code !== "string") return null;
  return {
    code,
    message: typeof message === "string" ? message : code,
    details,
  };
}

function parseFields(details: unknown): HetznerFieldError[] {
  if (!isRecord(details) || !Array.isArray(details.fields)) return [];
  return details.fields.flatMap((field: unknown) => {
    if (!isRecord(field) || typeof field.name !== "string") return [];
    const messages = Array.isArray(field.messages)
      ? field.messages.filter(
          (message: unknown): message is string => typeof message === "string",
        )
      : [];
    return [{ name: field.name, messages }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
