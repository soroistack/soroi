import type { RefObject } from "react";
import type { SheetRowData } from "~/features/translations/translation-types";
import { useEffect, useRef } from "react";
import { demoProject, LOCALES } from "~/features/landing/demo-project";

type Save = (
  key: string,
  message: string,
  edits: { locale: string; value: string }[],
) => Promise<number | null>;

const { slug } = demoProject;

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (name: string) => items.get(name) ?? null,
    setItem: (name: string, value: string) => void items.set(name, value),
    removeItem: (name: string) => void items.delete(name),
  };
}

// Runs the real in-page editor (/overlay.js) inside the demo site. Its requests are answered here,
// and the visitor counts as signed in.
export function usePageEditor({
  frame,
  rows,
  save,
}: {
  frame: RefObject<HTMLIFrameElement | null>;
  rows: SheetRowData[];
  save: Save;
}) {
  const latest = useRef({ rows, save });
  latest.current = { rows, save };

  useEffect(() => {
    const element = frame.current;
    if (!element) return;

    async function answer(url: string, init?: RequestInit) {
      if (url.endsWith("/texts"))
        return {
          project: demoProject,
          locales: LOCALES,
          branches: [],
          user: { name: "You" },
          guides: {},
          keys: latest.current.rows.map((row) => ({
            key: row.key,
            description: "",
            stale: row.stale,
            values: Object.fromEntries(
              Object.entries(row.cells).map(([code, cell]) => [
                code,
                cell.value ?? "",
              ]),
            ),
          })),
        };
      if (url.endsWith("/save")) {
        const { message, edits } = JSON.parse(String(init?.body)) as {
          message: string;
          edits: { key: string; locale: string; value: string }[];
        };
        return {
          changeNumber: await latest.current.save(
            edits[0]?.key ?? "",
            message,
            edits,
          ),
        };
      }
      return { others: [] };
    }

    function start() {
      const page = element!.contentWindow as
        | (Window & typeof globalThis)
        | null;
      const document = page?.document;
      if (!page || !document?.querySelector("main")) return;
      if (document.querySelector("script")) return;
      const signIn = {
        token: "demo",
        userName: "You",
        expiresAt: new Date(Date.now() + 43_200_000).toISOString(),
      };
      for (const name of ["localStorage", "sessionStorage"])
        Object.defineProperty(page, name, { value: memoryStorage() });
      page.localStorage.setItem(
        `copydeck:${location.origin}:${slug}`,
        JSON.stringify(signIn),
      );
      page.fetch = async (url, init) =>
        Response.json(await answer(String(url), init));
      page.open = () => {
        page.postMessage({ ...signIn, type: "copydeck:grant", project: slug });
        return null;
      };
      document.addEventListener("click", (event) => {
        const path = event.composedPath();
        if (path.some((node) => (node as Element).tagName === "A"))
          event.preventDefault();
      });
      const script = document.createElement("script");
      script.src = `${location.origin}/overlay.js`;
      script.dataset.project = slug;
      script.addEventListener("load", () => {
        document.querySelector("#copydeck-overlay")?.shadowRoot?.append(
          Object.assign(document.createElement("style"), {
            textContent:
              ".card a { display: none } @media (width < 380px) { .brand { display: none } }",
          }),
        );
        document.dispatchEvent(
          new page.KeyboardEvent("keydown", {
            code: "KeyE",
            altKey: true,
            shiftKey: true,
          }),
        );
      });
      document.body.append(script);
    }

    start();
    element.addEventListener("load", start);
    return () => element.removeEventListener("load", start);
  }, [frame]);
}
