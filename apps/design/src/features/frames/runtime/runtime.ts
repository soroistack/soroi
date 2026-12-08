// The script every screen frame loads: React, a small module loader and the height report to the
// board. `pnpm runtime` bundles it to public/runtime/react.js. It runs inside the sandboxed frame.
import React from "react";
import JsxRuntime from "react/jsx-runtime";
import ReactDOM from "react-dom";
import ReactDOMClient from "react-dom/client";

type ModuleFactory = (
  module: { exports: Record<string, unknown> },
  exports: Record<string, unknown>,
  require: (specifier: string) => unknown,
) => void;

const packages: Record<string, unknown> = {
  react: React,
  "react-dom": ReactDOM,
  "react-dom/client": ReactDOMClient,
  "react/jsx-runtime": JsxRuntime,
};

function componentOf(specifier: string) {
  if (/^(\.{0,2}\/|@\/)?components$/.test(specifier)) return "*";
  const match =
    /^(?:\.{1,2}\/|@\/|components\/)(?:.*\/)?([^/]+?)(?:\.[jt]sx?)?$/.exec(
      specifier,
    );
  return match?.[1] ?? null;
}

function showError(error: unknown) {
  const text =
    error instanceof Error ? (error.stack ?? error.message) : String(error);
  const box = document.createElement("pre");
  box.textContent = `This screen failed to render.\n\n${text}`;
  box.style.cssText =
    "margin:0;padding:24px;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;color:#9f1d1d;background:#fff1f1;min-height:100vh;box-sizing:border-box";
  document.body.replaceChildren(box);
}

// The board sizes frames to their content. The frame has an opaque origin, so it posts to any parent.
// The board may start listening after the first report, so it can ask again with "soroi:measure".
function reportHeight() {
  let last = 0;
  const send = () => {
    const height = Math.ceil(document.documentElement.scrollHeight);
    if (height === last) return;
    last = height;
    window.parent.postMessage({ type: "soroi:height", height }, "*");
  };
  new ResizeObserver(send).observe(document.documentElement);
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    if ((event.data as { type?: string })?.type !== "soroi:measure") return;
    last = 0;
    send();
  });
  send();
}

function boot(factories: Record<string, ModuleFactory>, screen: string) {
  const cache = new Map<string, Record<string, unknown>>();
  const load = (name: string): Record<string, unknown> => {
    const cached = cache.get(name);
    if (cached) return cached;
    const factory = factories[name];
    if (!factory)
      throw new Error(`No component named "${name}" on this board.`);
    const module = { exports: {} as Record<string, unknown> };
    cache.set(name, module.exports);
    factory(module, module.exports, require);
    cache.set(name, module.exports);
    return module.exports;
  };
  // "components" gives every component's exports, read when used so import cycles still work.
  const barrel = () => {
    const all: Record<string, unknown> = {};
    for (const name of Object.keys(factories)) {
      if (name === screen) continue;
      Object.defineProperty(all, name, {
        enumerable: true,
        get: () => {
          const exports = load(name);
          return exports[name] ?? exports.default;
        },
      });
    }
    return all;
  };
  function require(specifier: string): unknown {
    if (specifier in packages) return packages[specifier];
    const name = componentOf(specifier);
    if (name === "*") return barrel();
    if (name) return load(name);
    throw new Error(`Cannot import "${specifier}".`);
  }

  try {
    const exports = load(screen);
    const Screen = (exports.default ??
      exports.Screen ??
      Object.values(exports).find((value) => typeof value === "function")) as
      | React.ComponentType
      | undefined;
    if (!Screen) throw new Error("The screen has no default export.");
    const root = ReactDOMClient.createRoot(document.getElementById("root")!, {
      onUncaughtError: showError,
    });
    root.render(React.createElement(Screen));
  } catch (error) {
    showError(error);
  }
  reportHeight();
}

(window as unknown as { SoroiRuntime: unknown }).SoroiRuntime = {
  boot,
  reportHeight,
};
