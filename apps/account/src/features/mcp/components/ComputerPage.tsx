import { useState } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { allowComputer } from "~/features/mcp/functions";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { FormError } from "~/ui/FormError";

const route = getRouteApi("/computer");

export function ComputerPage() {
  const { current } = route.useLoaderData();
  const { key, name } = route.useSearch();
  const [state, setState] = useState<"ask" | "saving" | "done" | "failed">(
    "ask",
  );

  if (!key) {
    return (
      <AuthLayout title="Connect a computer">
        <FormError message="This link is not complete. On your computer, open Tailor, Claude, and turn on access there." />
      </AuthLayout>
    );
  }
  if (state === "done") {
    return (
      <AuthLayout
        title={`${name} is connected`}
        description="No agent can use it yet. Pick the agents that may, for example Claude."
      >
        <Link to="/agents" className={buttonVariants({ variant: "primary" })}>
          Pick agents
        </Link>
      </AuthLayout>
    );
  }

  async function connect() {
    setState("saving");
    const result = await allowComputer({ data: { keyHash: key, name } });
    setState(result.ok ? "done" : "failed");
  }

  return (
    <AuthLayout
      title={`Connect ${name}?`}
      description="Your AI agents can then use the tools and folders you allowed on that computer, and only the agents you pick."
    >
      <div className="rounded-panel bg-surface flex flex-col gap-1 px-4 py-4">
        <span className="text-fg-muted text-sm">
          Your computer must show this code
        </span>
        <span className="text-title font-mono font-medium">
          {key.slice(0, 4).toUpperCase()} {key.slice(4, 8).toUpperCase()}
        </span>
      </div>
      <p className="text-fg-muted text-sm">
        Connect only if you just turned this on yourself. If someone sent you
        this link, close the page.
        {current ? ` It takes the place of ${current}.` : null}
      </p>
      {state === "failed" ? (
        <FormError message="Could not connect. Reload the page and try again." />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          loading={state === "saving"}
          onClick={() => void connect()}
        >
          The code matches, connect
        </Button>
        <Link to="/" className={buttonVariants({ variant: "ghost" })}>
          Cancel
        </Link>
      </div>
    </AuthLayout>
  );
}
