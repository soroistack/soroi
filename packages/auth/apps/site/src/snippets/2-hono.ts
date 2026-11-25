// no framework option: Hono gives a web Request
app.all("/auth/*", (c) => auth.handler(c.req.raw));

app.post("/api/sign-in", async (c) => {
  const api = auth.withRequest(c.req.raw);
  const result = await api.password.signIn(await c.req.json());
  return c.json(result, { headers: api.headers }); // headers carry the session cookie
});

// guard
app.use("/app/*", async (c, next) => {
  if (!(await auth.withRequest(c.req.raw).user())) return c.redirect(`/login?next=${encodeURIComponent(c.req.path)}`);
  await next();
});
