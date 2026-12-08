import { compileModule } from "~/features/frames/server/compile";
import { isHtmlDocument } from "~/features/prototypes/prototypes";

// Bump when public/runtime changes, so browsers drop their cached copy.
export const RUNTIME_VERSION = "2";

const SCREEN_KEY = "__screen__";

// Compiled code goes inside a <script>. A "</script" in a string would end the tag early.
function scriptSafe(text: string) {
  return text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
}

function styleSafe(text: string) {
  return text.replace(/<\/(style)/gi, "<\\/$1");
}

// Tailwind's browser build does not load remote @import rules, so font imports go in a plain <style>.
function splitImports(styles: string) {
  const imports: string[] = [];
  const rest = styles.replace(
    /@import\s+url\([^)]*\)[^;]*;|@import\s+["']https?:[^"']*["'][^;]*;/g,
    (rule) => {
      imports.push(rule);
      return "";
    },
  );
  return { imports: imports.join("\n"), rest };
}

function errorDocument(errors: string[]) {
  const text = errors
    .join("\n\n")
    .replace(/[&<>]/g, (char) =>
      char === "&" ? "&amp;" : char === "<" ? "&lt;" : "&gt;",
    );
  return `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0"><pre style="margin:0;padding:24px;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;color:#9f1d1d;background:#fff1f1;min-height:100vh;box-sizing:border-box">This screen does not compile.\n\n${text}</pre><script src="/runtime/react.js?v=${RUNTIME_VERSION}"></script><script>SoroiRuntime.reportHeight()</script></body></html>`;
}

// Old screens are whole HTML files. They get the height report and nothing else.
function htmlScreen(html: string) {
  const report = `<script src="/runtime/react.js?v=${RUNTIME_VERSION}"></script><script>SoroiRuntime.reportHeight()</script>`;
  return /<\/body>/i.test(html)
    ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${report}</body>`)
    : `${html}${report}`;
}

// One screen as a page: Tailwind's browser build, the board's styles, React and the compiled modules.
export function screenDocument(input: {
  title: string;
  code: string;
  styles: string;
  components: { name: string; code: string }[];
}) {
  if (isHtmlDocument(input.code)) return htmlScreen(input.code);
  const errors: string[] = [];
  const factories: string[] = [];
  for (const item of [
    ...input.components,
    { name: SCREEN_KEY, code: input.code },
  ]) {
    const compiled = compileModule(
      item.code,
      item.name === SCREEN_KEY ? input.title : item.name,
    );
    if (!compiled.ok) {
      errors.push(compiled.error);
      continue;
    }
    factories.push(
      `${JSON.stringify(item.name)}: function (module, exports, require) {\n${compiled.js}\n}`,
    );
  }
  if (errors.length > 0) return errorDocument(errors);
  const { imports, rest } = splitImports(input.styles);
  const title = input.title.replace(/[&<>]/g, "");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<base target="_blank">
${imports ? `<style>${styleSafe(imports)}</style>` : ""}
<script src="/runtime/tailwind.js?v=${RUNTIME_VERSION}"></script>
<style type="text/tailwindcss">${styleSafe(rest)}</style>
<script src="/runtime/react.js?v=${RUNTIME_VERSION}"></script>
</head>
<body>
<div id="root"></div>
<script>
SoroiRuntime.boot({
${scriptSafe(factories.join(",\n"))}
}, ${JSON.stringify(SCREEN_KEY)});
</script>
</body>
</html>`;
}
