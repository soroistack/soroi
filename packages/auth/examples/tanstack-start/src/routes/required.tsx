import { createFileRoute } from "@tanstack/react-router";
import { requiredUser } from "~/functions";

export const Route = createFileRoute("/required")({
  loader: () => requiredUser(),
  component: Required,
});

function Required() {
  const user = Route.useLoaderData();
  return <p data-testid="required-user">requireUser: {user.email}</p>;
}
