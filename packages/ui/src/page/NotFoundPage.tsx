import { Link } from "@tanstack/react-router";

import { buttonVariants } from "../buttons/button-variants";
import { notFoundMessage } from "./not-found-message";
import { StatusPage } from "./StatusPage";
import { useUiText } from "../text/ui-text";

// The router's 404. A loader can name what is missing with `notFound({ data: { message } })`.
export function NotFoundPage({
  data,
  description,
  homeLabel,
  className,
}: {
  data?: unknown;
  description?: string;
  homeLabel: string;
  className?: string;
}) {
  const text = useUiText();
  const message = notFoundMessage(data);
  return (
    <StatusPage
      code="404"
      title={message ?? text.notFoundTitle}
      tone="accent"
      className={className}
      actions={
        <Link to="/" className={buttonVariants({ variant: "primary" })}>
          {homeLabel}
        </Link>
      }
    >
      <p>
        {message
          ? text.notFoundMissing
          : (description ?? text.notFoundDescription)}
      </p>
    </StatusPage>
  );
}
