import { createFileRoute, redirect } from "@tanstack/react-router";
import { currentUser } from "~/functions";

export const Route = createFileRoute("/app")({
  beforeLoad: async ({ location }) => {
    const user = await currentUser();
    if (!user) throw redirect({ to: "/login", search: { next: location.href } });
    return { user };
  },
  component: App,
});

function App() {
  const { user } = Route.useRouteContext();
  return (
    <main>
      <h1>App</h1>
      <p data-testid="signed-in-as">Signed in as {user.email}</p>
    </main>
  );
}
