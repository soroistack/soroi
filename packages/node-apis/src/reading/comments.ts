import ts from "typescript";

export interface Told {
  name?: string;
  about?: string;
  group?: string;
  hidden: boolean;
  inputs: Note[];
  fields: Note[];
  answers: Note[];
}

export interface Note {
  name: string;
  about?: string;
  example?: unknown;
}

export function commentAt(file: ts.SourceFile, position: number): string | undefined {
  const last = ts.getLeadingCommentRanges(file.text, position)?.at(-1);
  if (!last) return undefined;
  const text = file.text.slice(last.pos, last.end);
  if (!text.startsWith("/**")) return undefined;
  const clean = text
    .slice(3, -2)
    .split("\n")
    .map((line) => line.replace(/^\s*\*? ?/, "").trimEnd())
    .join("\n")
    .trim();
  return clean === "" ? undefined : clean;
}

export function commentOf(node: ts.Node): string | undefined {
  let at = node;
  if (ts.isVariableDeclaration(at) && ts.isVariableDeclarationList(at.parent)) at = at.parent.parent;
  while (ts.isPropertyAccessExpression(at) || ts.isBinaryExpression(at) || ts.isExpressionStatement(at.parent)) at = at.parent;
  return commentAt(at.getSourceFile(), at.getFullStart());
}

export function aboutIn(node: ts.Node | undefined): string | undefined {
  const text = node && commentOf(node)?.split(/^@/m)[0]?.trim();
  return text ? text.replaceAll(/(?<!\n)\n(?!\n)/g, " ") : undefined;
}

function note(text: string): Note {
  const [, name = "", rest = ""] = /^(\S*)\s*(?:- )?([\s\S]*)$/.exec(text) ?? [];
  const [about = "", example] = rest.split(/\s*\bExample: /, 2);
  const given: Note = { name };
  if (about.startsWith("{") || about.startsWith("[")) given.example = parsed(about);
  else if (about !== "") given.about = about;
  if (example !== undefined) given.example = parsed(example);
  return given;
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function told(text: string | undefined): Told {
  const result: Told = { hidden: false, inputs: [], fields: [], answers: [] };
  if (!text) return result;
  const [main = "", ...tags] = text.split(/^@(?=\w)/m);
  for (const tag of tags) {
    const [, kind = "", raw = ""] = /^(\w+)\s*([\s\S]*)$/.exec(tag.trim()) ?? [];
    const rest = raw.replaceAll(/\s*\n\s*/g, " ");
    if (kind === "hidden" || kind === "internal") result.hidden = true;
    if (kind === "group") result.group = rest;
    if (kind === "input") result.inputs.push(note(rest));
    if (kind === "field") result.fields.push(note(rest));
    if (kind === "answer") result.answers.push(note(rest));
  }
  const [first = "", ...more] = main.trim().split(/\n\s*\n/);
  const title = first.replaceAll(/\s*\n\s*/g, " ");
  const paragraphs = more.map((part) => part.replaceAll(/(?<!\n)\n(?!\s*[-*])/g, " "));
  if (title.length > 80) result.about = [title, ...paragraphs].join("\n\n");
  else {
    if (title !== "") result.name = title.replace(/\.$/, "");
    if (paragraphs.length > 0) result.about = paragraphs.join("\n\n");
  }
  return result;
}
