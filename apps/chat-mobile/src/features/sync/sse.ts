/** The data of each finished server-sent event in the text, and the unfinished end of it. */
export function readEvents(text: string) {
  const parts = text.split("\n\n");
  const rest = parts.pop() ?? "";
  const events = parts.flatMap((part) => {
    const data = part
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice(6));
    return data.length ? [data.join("\n")] : [];
  });
  return { events, rest };
}
