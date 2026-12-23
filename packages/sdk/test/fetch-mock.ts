// Records every request the SDK makes and answers with the next queued response.
export type Call = { url: string; method: string; headers: Record<string, string>; body: string };

export function mockFetch() {
  const calls: Call[] = [];
  const answers: Response[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    // The SDK passes plain objects. happy-dom's Headers drops them, so they are copied by hand.
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(init?.headers ?? {})) {
      headers[name.toLowerCase()] = String(value);
    }
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers,
      body: typeof init?.body === "string" ? init.body : "",
    });
    return answers.shift() ?? Response.json({ id: "ok" });
  }) as typeof fetch;
  return {
    calls,
    answer: (response: Response) => answers.push(response),
    take: () => calls.splice(0, calls.length),
  };
}
