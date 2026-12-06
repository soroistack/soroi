// Prompts a person copies into their own agent. Soroi Design never calls a model itself.

interface PrototypeRef {
  id: string;
  title: string;
  brief: string;
}

interface OptionRef {
  id: string;
  name: string;
}

export function newOptionsPrompt(prototype: PrototypeRef, count: number) {
  const brief = prototype.brief.trim() || "(write what you want here)";
  return `In Soroi Design, make ${count} clearly different options for the prototype "${prototype.title}" (id ${prototype.id}). Read get_design_rules first.\n\nBrief: ${brief}`;
}

export function moreLikePrompt(
  prototype: PrototypeRef,
  option: OptionRef,
  count: number,
) {
  return `In Soroi Design, add ${count} new options to the prototype "${prototype.title}" (id ${prototype.id}) that build on option "${option.name}" (id ${option.id}). Read it with get_option first. Keep what works in it and try a different direction in each new option.`;
}

export function changeOptionPrompt(input: {
  prototype: PrototypeRef;
  option: OptionRef;
  request: string;
  element?: string | null;
}) {
  const about = input.element
    ? `\n\nIt is about this element: ${input.element}`
    : "";
  return `In Soroi Design, change option "${input.option.name}" (id ${input.option.id}) of the prototype "${input.prototype.title}". Read it with get_option first and keep my manual tweaks. Save it with update_option.${about}\n\nChange: ${input.request.trim() || "(write the change here)"}`;
}

// For any AI chat, without Soroi: the whole file goes along.
export function portablePrompt(input: {
  title: string;
  brief: string;
  optionName: string;
  html: string;
}) {
  const brief = input.brief.trim() ? `\nBrief: ${input.brief.trim()}\n` : "";
  return `This is an HTML prototype, "${input.title}", ${input.optionName}.${brief}\nChange it as I ask below and send back the whole HTML file. Keep the layout in flexbox or grid with gap and padding.\n\nWhat to change: \n\n\`\`\`html\n${input.html}\n\`\`\``;
}
