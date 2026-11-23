import type { PageOf } from "../app/types";
import { RepoList } from "../repos/RepoList";
import { Kbd } from "../ui/Kbd";
import { Link } from "../ui/Link";
import { PushTerminal } from "./PushTerminal";
import { SelfHostSection } from "./SelfHostSection";

const features = [
  ["Push and pull", "Over SSH with your keys, or over HTTPS with an access token."],
  ["Browse code", "Files, READMEs, commits, branches, tags, blame and diffs."],
  ["Merge requests", "Comment on lines, approve, see conflicts early, and merge with one click."],
  ["CI results", "Every run shows on its commit and merge request. Start builds in any CI with webhooks."],
  ["Import and mirror", "Copy a repository from GitHub once, or keep it in sync."],
  ["Single sign-on", "Log in with Keycloak, Authentik, Google or any other OIDC provider."],
];

const leftOut = ["Issues", "Package registry", "Wiki", "Pages", "Boards"];

const keys: [string[], string][] = [
  [["⌘K"], "jump anywhere"],
  [["t"], "find a file"],
  [["w"], "switch branch"],
  [["j", "k"], "move in lists"],
  [["g", "m"], "merge requests"],
];

const button = "flex h-10 items-center rounded-md px-4 text-sm font-medium";

export function LandingPage({ page }: { page: PageOf<"landing"> }) {
  const { data } = page;
  return (
    <div className="space-y-24 pt-6 pb-16 sm:pt-12">
      <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <h1 className="max-w-xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl sm:leading-tight">Git hosting with nothing extra.</h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-muted">
            Push over SSH or HTTPS, review merge requests line by line, and connect the CI you already run. One program, one data folder.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={data.signupAllowed ? "/signup" : "/login"} className={`${button} bg-accent text-accent-fg hover:brightness-110`}>
              {data.signupAllowed ? "Create an account" : "Log in"}
            </Link>
            <a href="#self-host" className={`${button} border border-line-strong bg-panel hover:bg-hover`}>
              Host it yourself
            </a>
          </div>
        </div>
        <div className="min-w-0">
          <PushTerminal sshExample={data.sshExample} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr]">
        <h2 className="text-2xl font-semibold tracking-tight">What you get</h2>
        <dl className="divide-y divide-line border-y border-line">
          {features.map(([title, text]) => (
            <div key={title} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-medium">{title}</dt>
              <dd className="text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr]">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Left out on purpose</h2>
          <p className="mt-3 max-w-md text-base leading-7 text-muted">
            Keep using the tools you already have for these. Fewer features means faster pages and less to keep up to date.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-8 gap-y-3 text-3xl font-semibold tracking-tight text-faint sm:text-4xl">
          {leftOut.map((f) => (
            <li key={f} className="line-through decoration-accent decoration-2">
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr]">
        <h2 className="text-2xl font-semibold tracking-tight">Made for the keyboard</h2>
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {keys.map(([combo, label]) => (
            <li key={label} className="flex items-center gap-3">
              <span className="flex w-16 gap-1">
                {combo.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
              <span className="text-muted">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      {data.repos.length > 0 && (
        <section className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr]">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Public repositories</h2>
            <p className="mt-3 text-base text-muted">Browse them without an account.</p>
          </div>
          <div>
            <RepoList repos={data.repos.slice(0, 6)} />
            {data.repos.length > 6 && (
              <Link href="/explore" className="mt-3 inline-block text-sm text-accent hover:underline">
                See all {data.repos.length}
              </Link>
            )}
          </div>
        </section>
      )}

      <SelfHostSection data={data} />
    </div>
  );
}
