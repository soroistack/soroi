// The message a 404 carries, e.g. `notFound({ data: { message: "App not found." } })` in a loader.
export function notFoundMessage(data: unknown) {
  if (typeof data !== "object" || data === null) return null;
  const message = (data as { message?: unknown }).message;
  return typeof message === "string" && message !== "" ? message : null;
}

// A tRPC NOT_FOUND that no loader turned into a 404. Checked by shape, so the package needs no tRPC.
export function isNotFoundError(error: unknown) {
  if (typeof error !== "object" || error === null) return false;
  const data = (error as { data?: unknown }).data;
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { code?: unknown }).code === "NOT_FOUND"
  );
}
