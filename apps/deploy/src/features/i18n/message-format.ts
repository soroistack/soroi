// A small ICU MessageFormat subset, enough for the app's texts:
//   {name}                                   a value; numbers get the locale's digits
//   {count, plural, =0 {…} one {# app} other {# apps}}   # is the count
//   {kind, select, server {…} other {…}}
//   <b>bold</b>                              a tag that t.rich() turns into an element
// Soroi Translate shows {placeholders} as they are, so translators keep them.

export type MessageNode =
  | { type: "text"; value: string }
  | { type: "arg"; name: string }
  | { type: "pound" }
  | {
      type: "plural" | "select";
      name: string;
      options: Record<string, MessageNode[]>;
    }
  | { type: "tag"; name: string; children: MessageNode[] };

export type MessageValue = string | number | Date | null | undefined;
export type MessageValues = Record<string, MessageValue>;

interface Cursor {
  source: string;
  index: number;
}

function fail(cursor: Cursor, problem: string): never {
  throw new Error(`${problem} at ${cursor.index} in message: ${cursor.source}`);
}

function readName(cursor: Cursor) {
  const match = /^\s*([A-Za-z0-9_]+)\s*/.exec(
    cursor.source.slice(cursor.index),
  );
  if (!match?.[1]) fail(cursor, "Expected a name");
  cursor.index += match[0].length;
  return match[1];
}

function parseNodes(
  cursor: Cursor,
  until: "end" | "}" | string,
  inPlural: boolean,
): MessageNode[] {
  const nodes: MessageNode[] = [];
  let text = "";
  const flush = () => {
    if (text) nodes.push({ type: "text", value: text });
    text = "";
  };
  const { source } = cursor;
  while (cursor.index < source.length) {
    const char = source[cursor.index];
    if (until === "}" && char === "}") {
      flush();
      cursor.index++;
      return nodes;
    }
    if (until.startsWith("</") && source.startsWith(until, cursor.index)) {
      flush();
      cursor.index += until.length;
      return nodes;
    }
    if (char === "{") {
      flush();
      cursor.index++;
      nodes.push(parseArgument(cursor));
      continue;
    }
    if (char === "#" && inPlural) {
      flush();
      cursor.index++;
      nodes.push({ type: "pound" });
      continue;
    }
    const tag = /^<([a-z][a-zA-Z0-9]*)>/.exec(source.slice(cursor.index));
    if (char === "<" && tag?.[1]) {
      flush();
      cursor.index += tag[0].length;
      const children = parseNodes(cursor, `</${tag[1]}>`, inPlural);
      nodes.push({ type: "tag", name: tag[1], children });
      continue;
    }
    text += char;
    cursor.index++;
  }
  if (until !== "end") fail(cursor, `Missing ${until}`);
  flush();
  return nodes;
}

function parseArgument(cursor: Cursor): MessageNode {
  const name = readName(cursor);
  const { source } = cursor;
  if (source[cursor.index] === "}") {
    cursor.index++;
    return { type: "arg", name };
  }
  if (source[cursor.index] !== ",") fail(cursor, "Expected , or }");
  cursor.index++;
  const kind = readName(cursor);
  if (kind !== "plural" && kind !== "select")
    fail(cursor, `Unknown argument type ${kind}`);
  if (source[cursor.index] !== ",") fail(cursor, "Expected ,");
  cursor.index++;
  const options: Record<string, MessageNode[]> = {};
  for (;;) {
    const option = /^\s*(=?[A-Za-z0-9_]+)\s*\{/.exec(
      source.slice(cursor.index),
    );
    if (!option?.[1]) break;
    cursor.index += option[0].length;
    options[option[1]] = parseNodes(cursor, "}", kind === "plural");
  }
  const close = /^\s*\}/.exec(source.slice(cursor.index));
  if (!close) fail(cursor, "Expected } after the options");
  cursor.index += close[0].length;
  if (!options.other) fail(cursor, `{${name}, ${kind}} needs an other option`);
  return { type: kind, name, options };
}

const parsed = new Map<string, MessageNode[]>();

export function parseMessage(source: string) {
  let nodes = parsed.get(source);
  if (!nodes) {
    nodes = parseNodes({ source, index: 0 }, "end", false);
    parsed.set(source, nodes);
  }
  return nodes;
}

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function pluralRule(locale: string) {
  let rule = pluralRules.get(locale);
  if (!rule) {
    rule = new Intl.PluralRules(locale);
    pluralRules.set(locale, rule);
  }
  return rule;
}

function numberFormat(locale: string) {
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale);
    numberFormats.set(locale, format);
  }
  return format;
}

function valueText(locale: string, value: MessageValue) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return numberFormat(locale).format(value);
  if (value instanceof Date) return value.toISOString();
  return value;
}

// Calls `tag` for each <tag> and `text` for plain text, so t() and t.rich() share one walk.
export function renderMessage<T>(
  nodes: MessageNode[],
  locale: string,
  values: MessageValues,
  out: { text: (value: string) => T; tag: (name: string, children: T[]) => T },
  pound?: number,
): T[] {
  const parts: T[] = [];
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        parts.push(out.text(node.value));
        break;
      case "arg":
        parts.push(out.text(valueText(locale, values[node.name])));
        break;
      case "pound":
        parts.push(
          out.text(pound === undefined ? "#" : valueText(locale, pound)),
        );
        break;
      case "tag":
        parts.push(
          out.tag(
            node.name,
            renderMessage(node.children, locale, values, out, pound),
          ),
        );
        break;
      case "plural": {
        const raw = values[node.name];
        const count = typeof raw === "number" ? raw : Number(raw ?? 0);
        const option =
          node.options[`=${count}`] ??
          node.options[pluralRule(locale).select(count)] ??
          node.options.other ??
          [];
        parts.push(...renderMessage(option, locale, values, out, count));
        break;
      }
      case "select": {
        const key = String(values[node.name] ?? "");
        const option = node.options[key] ?? node.options.other ?? [];
        parts.push(...renderMessage(option, locale, values, out, pound));
        break;
      }
    }
  }
  return parts;
}

export function formatMessage(
  source: string,
  locale: string,
  values: MessageValues = {},
) {
  return renderMessage(parseMessage(source), locale, values, {
    text: (value) => value,
    tag: (_name, children) => children.join(""),
  }).join("");
}

// Argument names, plural and select names, and tag names. The locale check compares them.
export function messageShape(source: string) {
  const args = new Set<string>();
  const tags = new Set<string>();
  const plurals: { name: string; options: string[] }[] = [];
  const walk = (nodes: MessageNode[]) => {
    for (const node of nodes) {
      if (node.type === "arg") args.add(node.name);
      if (node.type === "tag") {
        tags.add(node.name);
        walk(node.children);
      }
      if (node.type === "plural" || node.type === "select") {
        args.add(node.name);
        if (node.type === "plural")
          plurals.push({ name: node.name, options: Object.keys(node.options) });
        for (const option of Object.values(node.options)) walk(option);
      }
    }
  };
  walk(parseMessage(source));
  return { args, tags, plurals };
}
