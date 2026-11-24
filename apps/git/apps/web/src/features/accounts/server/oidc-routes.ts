import { safeNextPath } from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import { discover, providerById } from "~/features/accounts/server/oidc";

const loginError = (code: string) =>
  new Response(null, {
    status: 302,
    headers: { location: `/login?error=${code}` },
  });

// Sends the browser to the provider. better-auth keeps the state and the PKCE verifier.
export async function startOidcLogin(request: Request, providerId: string) {
  const provider = providerById(providerId);
  if (!provider) return new Response("Not found\n", { status: 404 });
  try {
    await discover(provider);
  } catch (error) {
    console.error("oidc start", provider.id, error);
    return new Response(
      "The login provider is not reachable. Try again later.\n",
      { status: 502 },
    );
  }
  const next = safeNextPath(
    new URL(request.url).searchParams.get("next") ?? undefined,
  );
  const { headers, response } = await auth.api.signInWithOAuth2({
    body: {
      providerId: provider.id,
      callbackURL: next,
      errorCallbackURL: "/login",
      disableRedirect: true,
    },
    headers: request.headers,
    returnHeaders: true,
  });
  const out = new Headers({ location: response.url });
  for (const cookie of headers.getSetCookie()) out.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers: out });
}

// better-auth's error names become the login page's codes, so the page shows its own text.
function codeFor(error: string) {
  if (error === "state_mismatch" || error === "please_restart_the_process")
    return "state";
  if (error === "oauth_code_verification_failed") return "exchange";
  if (error === "signup_closed" || error === "signup_disabled") return "closed";
  if (error === "unable_to_create_session") return "session";
  return "account";
}

// Runs better-auth's callback, then points every failure at the login page with a known code.
export async function finishOidcLogin(request: Request, providerId: string) {
  const provider = providerById(providerId);
  if (!provider) return new Response("Not found\n", { status: 404 });
  if (new URL(request.url).searchParams.has("error"))
    return loginError("refused");
  // After a restart the PKCE choice is read again before the code exchange needs it.
  await discover(provider).catch(() => undefined);
  const res = await auth.handler(request);
  const location = res.headers.get("location");
  if (!location) return res.status < 400 ? res : loginError("account");
  const target = new URL(location, request.url);
  const error = target.searchParams.get("error");
  if (!error) return res;
  const out = new Headers(res.headers);
  out.set("location", `/login?error=${codeFor(error)}`);
  return new Response(null, { status: 302, headers: out });
}
