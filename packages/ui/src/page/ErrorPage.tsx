import type { ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";

import { Button } from "../buttons/Button";
import { buttonVariants } from "../buttons/button-variants";
import { isNotFoundError } from "./not-found-message";
import { NotFoundPage } from "./NotFoundPage";
import { StatusPage } from "./StatusPage";
import { fillUiText, useUiText } from "../text/ui-text";

// The router's error page. Try again reloads the route data. A tRPC NOT_FOUND shows the 404.
export function ErrorPage({
  error,
  reset,
  appName,
  homeLabel,
  className,
}: Pick<ErrorComponentProps, "error" | "reset"> & {
  appName: string;
  homeLabel: string;
  className?: string;
}) {
  const text = useUiText();
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  const message =
    error instanceof Error && error.message !== "" ? error.message : null;

  if (isNotFoundError(error)) {
    return (
      <NotFoundPage
        data={{ message }}
        homeLabel={homeLabel}
        className={className}
      />
    );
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
    <StatusPage
      code="Error"
      title={text.errorTitle}
      tone="danger"
      detail={message}
      className={className}
      actions={
        <>
          <Button
            variant="primary"
            loading={retrying}
            onClick={() => void retry()}
          >
            <RotateCw aria-hidden />
            {text.tryAgain}
          </Button>
          <Link to="/" className={buttonVariants({ variant: "ghost" })}>
            {homeLabel}
          </Link>
        </>
      }
    >
      <p>
        {fillUiText(text.errorText, { app: appName })}
      </p>
    </StatusPage>
  );
}
