import { Link } from "@tanstack/react-router";
import { ShellMessage } from "~/features/shell/components/ShellMessage";
import { notFoundMessage } from "~/platform/route-errors";
import { buttonVariants } from "~/ui/button-variants";

// The router's 404. `data.message` comes from notFoundOnMissing, e.g. "App not found."
export function NotFound({ data }: { data?: unknown }) {
  const message = notFoundMessage(data);
  return (
    <ShellMessage
      code="404 · signal lost"
      title={message ?? "Lost in space"}
      tone="danger"
      actions={
        <Link to="/" className={buttonVariants({ variant: "primary" })}>
          Back to mission control
        </Link>
      }
    >
      <p>
        {message
          ? "It may have been deleted, or it belongs to another workspace."
          : "Nothing answers at this address. It may have moved, or it never launched."}
      </p>
    </ShellMessage>
  );
}
