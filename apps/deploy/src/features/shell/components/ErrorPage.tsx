import type { ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";
import { NotFound } from "~/features/shell/components/NotFound";
import { ShellMessage } from "~/features/shell/components/ShellMessage";
import { trpcErrorCode } from "~/platform/route-errors";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";

// The router's error page. A NOT_FOUND from a query that no loader caught still shows the 404.
export function ErrorPage({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  const message =
    error instanceof Error && error.message !== "" ? error.message : null;

  if (trpcErrorCode(error) === "NOT_FOUND") {
    return <NotFound data={{ message }} />;
  }

  async function retry() {
    setRetrying(true);
    try {
      await router.invalidate();
      reset();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <ShellMessage
      code="error · signal interrupted"
      title="This page did not load"
      tone="flare"
      actions={
        <>
          <Button
            variant="primary"
            loading={retrying}
            onClick={() => void retry()}
          >
            <RotateCw aria-hidden />
            Try again
          </Button>
          <Link to="/" className={buttonVariants({ variant: "ghost" })}>
            Back to mission control
          </Link>
        </>
      }
    >
      <p>
        Dokkr could not load this page. Your servers and apps keep running. Try
        again in a moment.
      </p>
      {message ? (
        <p className="text-fg-subtle border-line rounded-control border px-3 py-2 font-mono text-xs break-words">
          {message}
        </p>
      ) : null}
    </ShellMessage>
  );
}
