import type { AttachListing } from "@soroi/suite";

// Every app with the picker serves this route: GET lists the person's files, POST copies one.
const ROUTE = "/api/from-files";

async function answerOf<T>(response: Promise<Response>, failed: string) {
  const answer = await response.catch(() => null);
  const data = (await answer?.json().catch(() => null)) as (T & { message?: string }) | null | undefined;
  if (!answer?.ok || !data) throw new Error(data?.message ?? failed);
  return data;
}

/** A folder, a search, or the top. An error comes back as a value, so the dialog can show it. */
export async function listFromFiles(at: { folder?: string; q?: string }): Promise<AttachListing | { error: string }> {
  try {
    return await answerOf<AttachListing>(
      fetch(`${ROUTE}?${new URLSearchParams(at)}`),
      "Your files did not load.",
    );
  } catch (error) {
    return { error: (error as Error).message };
  }
}

/** Asks the app's server to copy a file from Soroi Files. The error message is ready to show. */
export function copyFromFiles<T>(input: { fileId: string } & Record<string, unknown>) {
  return answerOf<T>(
    fetch(ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
    "The file was not attached. Try again.",
  );
}
