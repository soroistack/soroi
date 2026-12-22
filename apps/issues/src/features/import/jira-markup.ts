// Jira exports descriptions in its own markup. Issues stores Markdown.
const CODE_TAG = /^\s*\{(code|noformat)(?::([^}]*))?\}\s*$/;

function inline(text: string) {
  return text
    .replace(/\{color(?::[^}]*)?\}/g, "")
    .replace(/\{(?:code|noformat)(?::[^}]*)?\}/g, "`")
    .replace(/\{\{([^{}]+)\}\}/g, "`$1`")
    .replace(/![^!\s|]+\.(?:png|jpe?g|gif|webp|svg)(?:\|[^!]*)?!/gi, "")
    .replace(/\[([^[\]|]+)\|([^[\]|\s]+)(?:\|[^[\]]*)?\]/g, "[$1]($2)")
    .replace(/\[(https?:\/\/[^[\]\s|]+)\]/g, "<$1>")
    .replace(/(^|[\s(])\*(\S|\S[^*]*\S)\*(?=$|[\s.,;:!?)])/g, "$1**$2**")
    .replace(/(^|[\s(])-(\S|\S[^-]*\S)-(?=$|[\s.,;:!?)])/g, "$1~~$2~~");
}

const cells = (line: string, bar: string) =>
  line
    .trim()
    .split(bar)
    .slice(1)
    .map((cell) => inline(cell).trim())
    .filter((cell, index, all) => index < all.length - 1 || cell !== "");

export function jiraToMarkdown(markup: string) {
  const out: string[] = [];
  let code = false;
  let quote = false;
  for (const line of markup.replace(/\r\n?/g, "\n").split("\n")) {
    const tag = CODE_TAG.exec(line);
    if (tag) {
      const language = /^[a-z0-9+#]+$/i.exec(tag[2] ?? "")?.[0] ?? "";
      out.push(code ? "```" : `\`\`\`${language}`);
      code = !code;
      continue;
    }
    if (code) {
      out.push(line);
      continue;
    }
    if (line.trim() === "{quote}") {
      quote = !quote;
      continue;
    }
    if (/^\s*\{panel(?::[^}]*)?\}\s*$/.test(line)) continue;
    const [, level, title = ""] = /^\s*h([1-6])\.\s+(.*)$/.exec(line) ?? [];
    const [, bullets = "", item = ""] = /^\s*([*#-]+)\s+(.*)$/.exec(line) ?? [];
    const [, quoted] = /^\s*bq\.\s+(.*)$/.exec(line) ?? [];
    let next: string;
    if (level) {
      next = `${"#".repeat(Math.min(3, Number(level)))} ${inline(title)}`;
    } else if (bullets && !/^-{2,}$/.test(bullets)) {
      const marker = bullets.endsWith("#") ? "1." : "-";
      next = `${"   ".repeat(bullets.length - 1)}${marker} ${inline(item)}`;
    } else if (quoted) {
      next = `> ${inline(quoted)}`;
    } else if (/^\s*\|\|/.test(line)) {
      const heads = cells(line, "||");
      next = `| ${heads.join(" | ")} |\n| ${heads.map(() => "---").join(" | ")} |`;
    } else if (/^\s*\|/.test(line)) {
      next = `| ${cells(line, "|").join(" | ")} |`;
    } else {
      next = inline(line);
    }
    out.push(quote ? `> ${next}` : next);
  }
  if (code) out.push("```");
  return out.join("\n").trim();
}
