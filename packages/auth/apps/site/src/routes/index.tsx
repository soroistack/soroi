import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { errorCodes } from "virtual:docs-index";
import { snippets } from "virtual:snippets";
import { CodeTabs } from "~/components/CodeTabs";
import { CopyButton } from "~/components/CopyButton";
import { InstallBuilder } from "~/components/InstallBuilder";
import { SiteFooter } from "~/components/SiteFooter";
import { SiteHeader } from "~/components/SiteHeader";
import { optionsFromSearch, searchFromOptions, validateInstallSearch } from "~/lib/install-search";

export const Route = createFileRoute("/")({
  validateSearch: validateInstallSearch,
  component: Landing,
});

const SIGN_IN_ERRORS = new Set([
  "invalid_credentials",
  "email_not_verified",
  "access_denied",
  "rate_limited",
  "forbidden_origin",
]);

const FRAMEWORK_TABS = [
  { label: "TanStack Start", snippet: "2-tanstack" },
  { label: "Next.js", snippet: "2-next" },
  { label: "Hono", snippet: "2-hono" },
  { label: "Any framework", snippet: "2-any" },
];

type Step = { title: string; body: string; file?: string; snippet?: string };

const STEPS: Step[] = [
  {
    title: "Configure it once",
    body: "Sign-in methods, e-mails and pages go in one `createAuth()` call. The tables go into a Postgres schema called `auth`, created on first use.",
    file: "src/auth.ts",
    snippet: "1-auth",
  },
  {
    title: "Connect your framework",
    body: "Mount the `/auth/*` routes, call the API from POST handlers, and guard signed-in pages.",
  },
  {
    title: "Show errors in your own words",
    body: "`error` is a typed union, so your editor lists every case.",
    file: "login page",
    snippet: "3-login",
  },
];

const PARTS = [
  {
    name: "Sessions",
    body: "Kept on the server. The cookie holds a random token and the database stores its SHA-256 hash, so sign-out works at once.",
  },
  {
    name: "Sign-in methods",
    body: "E-mail and password with argon2id, Google and GitHub. Verification and reset e-mails through Resend or your own sender.",
  },
  { name: "twoFactor", code: true, body: "TOTP codes from any authenticator app, and recovery codes." },
  { name: "workspaces", code: true, body: "Members, roles and invites by e-mail." },
  { name: "tokens", code: true, body: "API tokens for scripts and CLIs." },
  {
    name: "MCP sign-in",
    body: "An OAuth server, so Claude Code, Cursor and other MCP clients connect through the browser.",
  },
  {
    name: "Runs on",
    body: "Bun 1.2+ or Node 24.7+, and PostgreSQL 13+. Adapters for TanStack Start and Next.js. Other frameworks use the web Request.",
  },
];

function InlineCode({ text }: { text: string }) {
  return text.split(/`([^`]+)`/).map((part, index) =>
    index % 2 ? (
      <code key={index} className="font-mono text-sm text-ink">
        {part}
      </code>
    ) : (
      part
    ),
  );
}

function CodePanel({ file, name }: { file: string; name: string }) {
  return (
    <figure className="code-panel min-w-0 overflow-hidden rounded-lg border border-rule bg-surface">
      <figcaption className="border-b border-rule px-5 py-2.5 font-mono text-xs text-muted">{file}</figcaption>
      <div dangerouslySetInnerHTML={{ __html: snippets[name].html }} />
    </figure>
  );
}

function Landing() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });

  return (
    <>
      <SiteHeader />
      <main id="content">
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-20 sm:px-6 lg:pt-24 lg:pb-24">
          <div className="max-w-3xl">
            <h1 className="text-5xl font-semibold tracking-tight text-balance sm:text-6xl">
              Simple auth for any TypeScript server.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Sessions, passwords, Google and GitHub in one config file. You keep your own pages.
            </p>
            <p className="mt-4 font-mono text-sm text-muted">Framework-agnostic · Type-safe results · Zero dependencies</p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-rule bg-raised py-1.5 pr-1.5 pl-4 font-mono text-sm">
                <code className="truncate">
                  <span className="text-muted select-none">$ </span>bun add @soroi/auth
                </code>
                <CopyButton
                  text="bun add @soroi/auth"
                  label="Copy"
                  className="shrink-0 rounded-md px-2.5 py-1.5 font-sans text-xs font-medium text-muted hover:bg-surface hover:text-ink"
                />
              </div>
              <Link
                to="/docs/$slug"
                params={{ slug: "introduction" }}
                className="inline-flex items-center justify-center rounded-lg bg-ink px-5 py-3 text-sm font-medium text-bg transition-transform duration-150 hover:opacity-90 active:scale-97"
              >
                Read the docs
              </Link>
            </div>
            <p className="mt-6 text-sm text-muted">
              Using a coding agent?{" "}
              <a href="#install-with-ai" className="link font-medium text-ink">
                Install with AI
              </a>
            </p>
          </div>
        </section>

        <section aria-labelledby="install-with-ai" className="border-t border-rule">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="install-with-ai" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  Install with AI
                </h2>
                <p className="mt-4 max-w-2xl text-lg text-muted">
                  Pick your setup and copy the prompt into Claude Code, Cursor or any coding agent.
                </p>
              </div>
              <Link to="/install" search={search} className="link shrink-0 text-sm font-medium">
                Open on its own page
              </Link>
            </div>
            <div className="mt-10">
              <InstallBuilder
                options={optionsFromSearch(search)}
                onChange={(options) => navigate({ search: searchFromOptions(options), replace: true, resetScroll: false })}
              />
            </div>
            <p className="mt-10 max-w-2xl text-sm text-muted">
              Every docs page also has a Markdown version: add <code className="font-mono text-ink">.md</code> to its URL.
              The whole API is in{" "}
              <a href="/llms-full.txt" className="link font-mono text-ink">
                /llms-full.txt
              </a>
              , the index in{" "}
              <a href="/llms.txt" className="link font-mono text-ink">
                /llms.txt
              </a>
              .
            </p>
          </div>
        </section>

        <section aria-labelledby="how" className="border-t border-rule">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 id="how" className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
              Three steps. No client code.
            </h2>
            <p className="mt-4 max-w-2xl text-lg text-muted">Nothing from the package runs in the browser.</p>
            <ol className="mt-12">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="grid gap-5 border-t border-rule py-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12"
                >
                  <div>
                    <h3 className="flex gap-3 text-lg font-semibold">
                      <span className="text-muted tabular-nums">{index + 1}</span>
                      {step.title}
                    </h3>
                    <p className="mt-2 text-muted lg:pl-6">
                      <InlineCode text={step.body} />
                    </p>
                  </div>
                  {step.snippet && step.file ? (
                    <CodePanel file={step.file} name={step.snippet} />
                  ) : (
                    <CodeTabs label="Framework" tabs={FRAMEWORK_TABS} />
                  )}
                </li>
              ))}
            </ol>
            <p className="mt-2">
              <Link to="/docs/$slug" params={{ slug: "getting-started" }} className="link font-medium">
                Read the full guide
              </Link>
            </p>
          </div>
        </section>

        <section aria-labelledby="errors" className="border-t border-rule bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-16">
              <div>
                <h2 id="errors" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                  Every failure has a name.
                </h2>
                <p className="mt-4 text-muted">
                  Calls that change something return <code className="font-mono text-sm text-ink">{"{ ok: false, error }"}</code>.
                  Type your messages as <code className="font-mono text-sm text-ink">{"Record<AuthError, string>"}</code> and
                  TypeScript lists each code you missed.
                </p>
                <p className="mt-6 flex items-center gap-2.5 text-sm text-muted">
                  <span aria-hidden="true" className="size-3 rounded-sm bg-accent" />
                  Codes that <code className="font-mono text-ink">password.signIn</code> can return
                </p>
                <p className="mt-6">
                  <Link to="/docs/$slug" params={{ slug: "errors" }} className="link font-medium">
                    When each code happens
                  </Link>
                </p>
              </div>
              <ul aria-label="AuthError codes" className="flex flex-wrap content-start gap-2">
                {errorCodes.map(({ code, when }) => (
                  <li key={code}>
                    <code
                      title={when}
                      className={`block rounded-md border px-2.5 py-1.5 font-mono text-sm ${
                        SIGN_IN_ERRORS.has(code)
                          ? "border-accent bg-accent text-accent-ink"
                          : "border-rule bg-raised text-ink"
                      }`}
                    >
                      {code}
                    </code>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="parts" className="border-t border-rule">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 id="parts" className="text-3xl font-semibold tracking-tight sm:text-4xl">
              What is in the package
            </h2>
            <dl className="mt-10 grid gap-x-16 lg:grid-cols-2">
              {PARTS.map((part) => (
                <div key={part.name} className="grid gap-1 border-t border-rule py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
                  <dt className={part.code ? "font-mono text-sm leading-6 font-medium" : "font-medium"}>{part.name}</dt>
                  <dd className="text-muted">{part.body}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-12 min-w-0">
              <p className="mb-4 max-w-3xl text-muted">
                Modules are off until you add them to <code className="font-mono text-sm text-ink">createAuth()</code>. Their
                functions exist only when the module is on, and TypeScript knows it.
              </p>
              <CodePanel file="src/auth.ts" name="modules" />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
