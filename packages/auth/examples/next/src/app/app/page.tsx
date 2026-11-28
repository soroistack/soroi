import { auth } from "@/auth";

export default async function AppPage() {
  const user = await auth.requireUser({ next: "/app" });
  return (
    <main>
      <h1>App</h1>
      <p data-testid="signed-in-as">Signed in as {user.email}</p>
      <form method="post" action="/auth/sign-out">
        <button data-testid="sign-out">Sign out</button>
      </form>
    </main>
  );
}
