/** An example as the reader copies it: text stays text, everything else is pretty JSON. */
export function exampleText(example: unknown) {
  return typeof example === "string"
    ? example
    : JSON.stringify(example, null, 2);
}
