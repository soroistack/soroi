// in createAuth: framework: tanstackStart()   (import from "@kaaarel/auth/tanstack")

// routes/auth.$.ts — the /auth/* routes
export const Route = createFileRoute("/auth/$")({ server: { handlers: auth.routes } });

// a server function — POST for every change
export const signIn = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string; next?: string }) => data)
  .handler(({ data }) => auth.password.signIn(data));

export const currentUser = createServerFn().handler(() => auth.user());

// guard: in the layout route of signed-in pages
beforeLoad: async ({ location }) => {
  const user = await currentUser();
  if (!user) throw redirect({ to: "/login", search: { next: location.href } });
  return { user };
},
