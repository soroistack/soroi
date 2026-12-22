import { transform } from "sucrase";

// The packages a screen or component may import. The frame runtime provides them.
export const RUNTIME_MODULES = [
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-runtime",
] as const;

// "./Button", "../components/Button", "@/components/Button" and "components/Button" all mean the
// component Button. "components" alone is every component at once.
export function componentOf(specifier: string) {
  if (/^(\.{0,2}\/|@\/)?components$/.test(specifier)) return "*";
  const match =
    /^(?:\.{1,2}\/|@\/|components\/)(?:.*\/)?([^/]+?)(?:\.[jt]sx?)?$/.exec(
      specifier,
    );
  return match?.[1] ?? null;
}

export type CompileResult =
  | { ok: true; js: string; imports: string[] }
  | { ok: false; error: string };

// TSX with ES imports to a CommonJS function body. Sucrase only strips types and rewrites syntax,
// so it never runs the code.
export function compileModule(code: string, fileName: string): CompileResult {
  try {
    const { code: js } = transform(code, {
      transforms: ["typescript", "jsx", "imports"],
      jsxRuntime: "automatic",
      production: true,
      filePath: `${fileName}.tsx`,
    });
    const imports = [...js.matchAll(/\brequire\((['"])([^'"]+)\1\)/g)].map(
      (match) => match[2]!,
    );
    return { ok: true, js, imports };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `${fileName}: ${message}` };
  }
}

// Import problems a push should refuse: packages Design does not have, components that do not exist.
export function importErrors(
  fileName: string,
  imports: string[],
  componentNames: Set<string>,
) {
  const errors: string[] = [];
  for (const specifier of imports) {
    if ((RUNTIME_MODULES as readonly string[]).includes(specifier)) continue;
    const name = componentOf(specifier);
    if (name === "*" || (name && componentNames.has(name))) continue;
    errors.push(
      name
        ? `${fileName}: imports the component "${name}", which the board does not have.`
        : `${fileName}: imports "${specifier}". Only react, react-dom and the board's own components can be imported. Write icons as inline SVG.`,
    );
  }
  return errors;
}
