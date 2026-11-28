import { SignInForm } from "@/components/forms";
import { describe } from "@/errors";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; verified?: string; next?: string }> }) {
  const { error, verified, next } = await searchParams;
  return (
    <main>
      <h1>Sign in</h1>
      {verified === "1" && <p data-testid="verified">E-mail confirmed. Sign in.</p>}
      {error && (
        <p role="alert" data-auth-error={error}>
          {describe(error)}
        </p>
      )}
      <SignInForm next={next} />
      <p>
        <a href={`/auth/google?next=${encodeURIComponent(next ?? "/app")}`}>Sign in with Google</a>
        {" · "}
        <a href={`/auth/dev?next=${encodeURIComponent(next ?? "/app")}`}>Dev login</a>
      </p>
    </main>
  );
}
