import { type ReactNode, useId } from "react";
import {
  type AccessMode,
  type Driver,
  type Framework,
  type InstallOptions,
  buildInstallPrompt,
  validInstallOptions,
} from "~/lib/install-prompt";
import { CopyButton } from "./CopyButton";

type Choice<K extends string> = { key: K; label: string; hint?: string };

const frameworks: Choice<Framework>[] = [
  { key: "tanstack-start", label: "TanStack Start" },
  { key: "nextjs", label: "Next.js", hint: "App Router" },
  { key: "hono", label: "Hono" },
  { key: "other", label: "Other", hint: "Anything with a web Request" },
];

const drivers: Choice<Driver>[] = [
  { key: "bun", label: "Bun", hint: "Built-in. Bun runtime only." },
  { key: "pg", label: "pg", hint: "node-postgres. For Node." },
  { key: "postgres-js", label: "postgres.js", hint: "For Node or Bun." },
];

const accessModes: Choice<AccessMode>[] = [
  { key: "open", label: "Open", hint: "Anyone can sign up." },
  { key: "closed", label: "Closed", hint: "No sign-up. You create users." },
  { key: "allowlist", label: "Allowlist", hint: "Listed e-mails or domains." },
];

const methods: Choice<keyof InstallOptions["methods"]>[] = [
  { key: "password", label: "E-mail + password" },
  { key: "google", label: "Google" },
  { key: "github", label: "GitHub" },
];

const modules: Choice<keyof InstallOptions["modules"]>[] = [
  { key: "twoFactor", label: "Two-factor", hint: "Authenticator codes." },
  { key: "workspaces", label: "Workspaces", hint: "Members, roles, invites." },
  { key: "tokens", label: "API tokens", hint: "For scripts and CLIs." },
  { key: "mcp", label: "MCP sign-in", hint: "Claude Code, Cursor." },
];

const extras: Choice<keyof InstallOptions["extras"]>[] = [
  { key: "settings", label: "Settings page", hint: "Password, sessions, accounts." },
  { key: "devLogin", label: "Dev login", hint: "One click. Localhost only." },
  { key: "tests", label: "Tests", hint: "Sign in with signInAs." },
];

const INVALID = "Pick at least one sign-in method";

type GroupProps = { legend: string; children: ReactNode; note?: ReactNode; four?: boolean };

function Group({ legend, children, note, four = false }: GroupProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className={`mt-2.5 grid gap-2 ${four ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-2" : "sm:grid-cols-3"}`}>{children}</div>
      {note}
    </fieldset>
  );
}

type OptionProps = {
  type: "radio" | "checkbox";
  name: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

function Option({ type, name, label, hint, checked, onChange }: OptionProps) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-rule bg-raised px-3 py-2.5 transition-colors duration-150 hover:border-muted has-checked:border-ink has-checked:bg-surface">
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-ink"
      />
      <span className="min-w-0">
        <span className="block text-sm leading-5 font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-5 text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "install.md";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

type Props = { options: InstallOptions; onChange: (options: InstallOptions) => void };

export function InstallBuilder({ options, onChange }: Props) {
  const id = useId();
  const prompt = buildInstallPrompt(options);
  const valid = validInstallOptions(options);

  function radios<K extends string>(field: "framework" | "driver" | "access", choices: Choice<K>[]) {
    return choices.map((choice) => (
      <Option
        key={choice.key}
        type="radio"
        name={`${id}-${field}`}
        label={choice.label}
        hint={choice.hint}
        checked={options[field] === choice.key}
        onChange={() => onChange({ ...options, [field]: choice.key })}
      />
    ));
  }

  function checkboxes<F extends "methods" | "modules" | "extras">(
    field: F,
    choices: Choice<keyof InstallOptions[F] & string>[],
  ) {
    return choices.map((choice) => (
      <Option
        key={choice.key}
        type="checkbox"
        name={`${id}-${field}`}
        label={choice.label}
        hint={choice.hint}
        checked={Boolean(options[field][choice.key])}
        onChange={(checked) => onChange({ ...options, [field]: { ...options[field], [choice.key]: checked } })}
      />
    ));
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10">
      <form className="flex min-w-0 flex-col gap-7" onSubmit={(event) => event.preventDefault()}>
        <Group legend="Framework" four>{radios("framework", frameworks)}</Group>
        <Group legend="Database driver">{radios("driver", drivers)}</Group>
        <Group
          legend="Sign-in methods"
          note={!valid && <p className="mt-2 text-sm font-medium">{INVALID}</p>}
        >
          {checkboxes("methods", methods)}
        </Group>
        <Group legend="Who can sign up">{radios("access", accessModes)}</Group>
        <Group legend="Modules" four>{checkboxes("modules", modules)}</Group>
        <Group legend="Extras">{checkboxes("extras", extras)}</Group>
      </form>

      <section
        aria-label="Prompt preview"
        className="flex min-w-0 flex-col self-start overflow-hidden rounded-xl border border-rule bg-raised shadow-sm lg:sticky lg:top-20"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-2.5 pr-2.5 pl-4">
          <p className="font-mono text-xs text-muted">install.md</p>
          <div className="flex gap-2">
            <CopyButton
              text={() => prompt}
              label="Copy"
              disabled={!valid}
              className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink transition-transform duration-150 hover:brightness-95 active:scale-97 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
            />
            <button
              type="button"
              onClick={() => download(prompt)}
              disabled={!valid}
              className="rounded-md border border-rule px-3 py-1.5 text-sm font-medium transition-transform duration-150 hover:bg-surface active:scale-97 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:active:scale-100"
            >
              Download install.md
            </button>
          </div>
        </div>
        <p aria-live="polite" className={valid ? "sr-only" : "border-b border-rule bg-surface px-4 py-2 text-sm font-medium"}>
          {valid ? "" : INVALID}
        </p>
        <pre
          tabIndex={0}
          aria-label="Install prompt"
          className={`max-h-120 overflow-auto px-4 py-4 font-mono text-xs leading-relaxed whitespace-pre-wrap lg:max-h-160 ${valid ? "" : "opacity-60"}`}
        >
          {prompt}
        </pre>
      </section>
    </div>
  );
}
