import type { SuiteLinks } from "~/features/accounts/suite-links";
import { useSuspenseQuery } from "@tanstack/react-query";
import { accountLoginHref } from "~/features/accounts/suite-links";
import { PushTerminal } from "~/features/landing/components/PushTerminal";
import { SelfHostSection } from "~/features/landing/components/SelfHostSection";
import { SuiteFooter } from "~/features/landing/components/SuiteFooter";
import { RepoList } from "~/features/repos/components/RepoList";
import { useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";
import { Kbd } from "~/ui/Kbd";
import { Link } from "~/ui/Link";

const features: [string, string][] = [
  [
    "Push and pull",
    "Over SSH with your keys, or over HTTPS with an access token.",
  ],
  ["Browse code", "Files, READMEs, commits, branches, tags, blame and diffs."],
  [
    "Merge requests",
    "Comment on lines, approve, see conflicts early, and merge with one click.",
  ],
  [
    "CI results",
    "Every run shows on its commit and merge request. Start builds in any CI with webhooks.",
  ],
  [
    "Import and mirror",
    "Copy a repository from GitHub once, or keep it in sync.",
  ],
  [
    "Single sign-on",
    "Log in with Keycloak, Authentik, Google or any other OIDC provider.",
  ],
];

// The hosted Git signs people in through Soroi and has no single sign-on of its own.
const suiteFeatures = features.filter(([title]) => title !== "Single sign-on");

const suiteFacts = ["merge requests", "⌘K to any line", "webhooks for any CI"];

const facts = ["one binary", "one data folder", "webhooks for any CI"];

const leftOut = ["Issues", "Package registry", "Wiki", "Pages", "Boards"];

const paletteExamples: [string, string][] = [
  ["shop", "open a repository"],
  ["cart.js", "open a file"],
  ["applyDiscount", "find a line of code"],
  [":42", "jump to line 42"],
  ["release", "switch branch or tag"],
  ["merge", "see merge requests"],
  ["tokens", "change a setting"],
];

const sectionTitle =
  "font-display text-2xl font-medium tracking-tight sm:text-3xl";

interface Props {
  signupAllowed: boolean;
  sshExample: string;
  baseUrl: string;
  sourceUrl: string;
  binary: { url: string; platform: string; size: number };
  suite: SuiteLinks | null;
}

export function LandingPage(data: Props) {
  const trpc = useTRPC();
  const { data: repos } = useSuspenseQuery(trpc.repos.public.queryOptions());
  return (
    <div className="space-y-24 pt-4 pb-16 sm:space-y-32 sm:pt-12">
      <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="font-display sm:text-hero max-w-xl text-4xl font-medium tracking-tight">
            Git hosting with nothing extra.
          </h1>
          <p className="text-fg-muted mt-6 max-w-lg text-lg leading-8">
            Push over SSH or HTTPS, review merge requests line by line, and
            connect the CI you already run.
            {data.suite ? null : " One program, one data folder."}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {data.suite ? (
              <a
                href={accountLoginHref(data.suite, "/")}
                className={buttonClasses("primary", "lg")}
              >
                Sign in
              </a>
            ) : (
              <>
                <Link
                  href={data.signupAllowed ? "/signup" : "/login"}
                  className={buttonClasses("primary", "lg")}
                >
                  {data.signupAllowed ? "Create an account" : "Log in"}
                </Link>
                <a href="#self-host" className={buttonClasses("ghost", "lg")}>
                  Host it yourself
                </a>
              </>
            )}
          </div>
          <ul className="text-fg-subtle mt-8 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs">
            {(data.suite ? suiteFacts : facts).map((f) => (
              <li key={f} className="flex items-center gap-2">
                <span className="bg-accent size-1.5 rounded-full" />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0">
          <PushTerminal sshExample={data.sshExample} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <h2 className={sectionTitle}>What you get</h2>
        <dl className="divide-line border-line divide-y border-y">
          {(data.suite ? suiteFeatures : features).map(([title, text]) => (
            <div
              key={title}
              className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6"
            >
              <dt className="text-fg font-medium">{title}</dt>
              <dd className="text-fg-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <div>
          <h2 className={sectionTitle}>Left out on purpose</h2>
          <p className="text-fg-muted mt-4 max-w-md leading-7">
            Keep using the tools you already have for these. Fewer features
            means faster pages and less to keep up to date.
          </p>
        </div>
        <ul className="font-display text-fg-subtle flex flex-wrap gap-x-8 gap-y-3 text-2xl font-medium tracking-tight sm:text-4xl">
          {leftOut.map((f) => (
            <li key={f} className="decoration-accent line-through decoration-2">
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <div>
          <h2 className={sectionTitle}>One key to get anywhere</h2>
          <p className="text-fg-muted mt-4 max-w-md leading-7">
            Press <Kbd>⌘K</Kbd> and type. Jump to any repository, file, line of
            code, branch, merge request or setting.
          </p>
        </div>
        <ul className="divide-line border-line divide-y border-y">
          {paletteExamples.map(([typed, result]) => (
            <li
              key={typed}
              className="grid grid-cols-2 items-center gap-6 py-3 sm:grid-cols-[12rem_1fr]"
            >
              <span className="text-fg truncate font-mono text-sm">
                {typed}
              </span>
              <span className="text-fg-muted">{result}</span>
            </li>
          ))}
        </ul>
      </section>

      {repos.length > 0 && (
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:gap-10">
          <div>
            <h2 className={sectionTitle}>Public repositories</h2>
            <p className="text-fg-muted mt-4">
              Browse them without an account.
            </p>
          </div>
          <div className="min-w-0">
            <RepoList repos={repos} />
          </div>
        </section>
      )}

      {data.suite ? (
        <SuiteFooter suite={data.suite} />
      ) : (
        <SelfHostSection
          baseUrl={data.baseUrl}
          binary={data.binary}
          sourceUrl={data.sourceUrl}
        />
      )}
    </div>
  );
}
