import type { Guide } from "~/features/docs/guide-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { CodeBlock } from "~/ui/CodeBlock";

export function LocalInstallNote({ sdk }: { sdk: Guide["sdk"] }) {
  const trpc = useTRPC();
  const { data: packages } = useSuspenseQuery(
    trpc.docs.localPackages.queryOptions(),
  );
  if (sdk === "none") return null;
  const command = {
    js: `npm install ${packages.js}`,
    python: `pip install ${packages.python}`,
    php: `composer config repositories.soroi-monitor path ${packages.phpPath}\ncomposer require soroi/monitor:@dev`,
  }[sdk];
  return (
    <div className="rounded-control border-accent/30 bg-accent/8 flex flex-col gap-2 border p-4">
      <p className="text-sm">
        <span className="font-medium">Local demo.</span>{" "}
        <span className="text-fg-muted">
          The package is not published yet. Install it from this server instead
          of the install step below.
        </span>
      </p>
      <CodeBlock label="local install command" code={command} />
    </div>
  );
}
