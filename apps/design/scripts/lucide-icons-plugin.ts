import type { Plugin } from "vite";

export const LUCIDE_ICONS_FILE = "lucide-icons.json";

// Reads every lucide icon in Node, outside the bundle. Bundling the 2,400 icon modules
// raised the build to 3.2 GB of memory, and the Deploy builder has 2 GB.
async function iconsJson() {
  const { default: imports } = await import("lucide-react/dynamicIconImports");
  const entries = await Promise.all(
    Object.entries(imports).map(async ([name, load]) => {
      const icon = (await load()) as { __iconData?: unknown };
      if (!icon.__iconData) throw new Error(`lucide icon ${name} has no data`);
      return [name, icon.__iconData] as const;
    }),
  );
  return JSON.stringify(Object.fromEntries(entries));
}

// Serves the icons as one static file: the dev server answers it, the client build writes it.
export function lucideIcons(): Plugin {
  let json: Promise<string> | undefined;
  const load = () => (json ??= iconsJson());
  return {
    name: "lucide-icons",
    configureServer(server) {
      server.middlewares.use(`/${LUCIDE_ICONS_FILE}`, (_req, res, next) => {
        load().then((body) => {
          res.setHeader("content-type", "application/json");
          res.end(body);
        }, next);
      });
    },
    async generateBundle() {
      if (this.environment.name !== "client") return;
      this.emitFile({
        type: "asset",
        fileName: LUCIDE_ICONS_FILE,
        source: await load(),
      });
    },
  };
}
