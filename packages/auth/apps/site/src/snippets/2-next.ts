// in createAuth: framework: nextjs()   (import from "@kaaarel/auth/next")

// app/auth/[...auth]/route.ts — the /auth/* routes
export const GET = auth.handler;
export const POST = auth.handler;

// app/actions.ts — server actions for every change
"use server";
export async function signIn(email: string, password: string, next?: string) {
  return auth.password.signIn({ email, password, next });
}

// guard: in a server component of a signed-in page
const user = await auth.requireUser({ next: "/app" });
