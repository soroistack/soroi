// Bun.serve, SvelteKit, React Router, Astro, Elysia: anything with a web Request

// 1. send every request under /auth/* to the package
if (url.pathname.startsWith("/auth/")) return auth.handler(request);

// 2. in a POST handler: call the API, then copy the Set-Cookie lines
const api = auth.withRequest(request);
const result = await api.password.signIn(await request.json());
return Response.json(result, { headers: api.headers });

// 3. guard signed-in pages
const user = await auth.withRequest(request).user();
if (!user) return Response.redirect(new URL(`/login?next=${url.pathname}`, url));
