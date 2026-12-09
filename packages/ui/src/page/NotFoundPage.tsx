import { Link } from "@tanstack/react-router";

import { buttonVariants } from "../buttons/button-variants";
import { notFoundMessage } from "./not-found-message";
import { StatusPage } from "./StatusPage";

// The router's 404. A loader can name what is missing with `notFound({ data: { message } })`.
export function NotFoundPage({
  data,
  description = "The link may be old, or the page has moved.",
  homeLabel,
  className,
}: {
  data?: unknown;
  description?: string;
  homeLabel: string;
  className?: string;
}) {
  const message = notFoundMessage(data);
  return (
    <StatusPage
      code="404"
      title={message ?? "No such page"}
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
          ? "It may have been deleted, or it belongs to another workspace."
          : description}
      </p>
    </StatusPage>
  );
}
