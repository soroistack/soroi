const HOW = {
  app: " in Roundtrip",
  agent: " with an agent",
  file: " from a file",
};

/** "28 Dec, 09:31 by Mari Tamm with an agent" */
export function changeLabel(
  change: { updatedBy: string | null; updatedFrom: keyof typeof HOW },
  when: string,
) {
  return `${when}${change.updatedBy ? ` by ${change.updatedBy}` : ""}${HOW[change.updatedFrom]}`;
}
