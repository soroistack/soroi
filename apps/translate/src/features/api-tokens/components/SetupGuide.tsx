import { TokenSettings } from "~/features/api-tokens/components/TokenSettings";
import { connectPrompt } from "~/features/projects/connect-prompt";
import { accountUrl } from "~/platform/account-links";
import { CodeBlock } from "~/ui/CodeBlock";

export function SetupGuide({
  baseUrl,
  slug,
  locales,
  sourceLocale,
}: {
  baseUrl: string;
  slug: string;
  locales: string[];
  sourceLocale: string;
}) {
  const prompt = connectPrompt({ baseUrl, slug, locales, sourceLocale });
  const install = `curl -fsSL ${baseUrl}/cli/translate.mjs -o scripts/translate.mjs
node scripts/translate.mjs init --url ${baseUrl} --project ${slug} --files src/locales/{locale}.json`;
  const script = `"scripts": { "translate": "node scripts/translate.mjs" }`;
  const ci = `- run: node scripts/translate.mjs check
  env:
    TRANSLATE_TOKEN: \${{ secrets.TRANSLATE_TOKEN }}`;
  const daily = `bun translate pull                 # write ${sourceLocale}.json and the others
bun translate push -m "Why"        # send new keys from the files
bun translate pull --branch <name> # a feature's texts, on its git branch`;

  return (
    <div className="flex flex-col gap-6">
      <TokenSettings slug={slug} title="1. Make a token" />

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">2. Connect the Soroi MCP</h3>
        <p className="text-caption text-fg-subtle">
          Your AI agent adds and changes texts through it, with your Soroi
          login. It needs no token.
        </p>
        <a
          href={accountUrl("/agents")}
          className="text-plasma self-start text-sm hover:underline"
        >
          AI agents in Soroi Account
        </a>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">3. Set up the repo</h3>
        <p className="text-caption text-fg-subtle">
          Paste this to your AI agent in the app's repo. It installs the
          translate CLI and adds the CI check.
        </p>
        <CodeBlock code={prompt} label="agent instructions" wrap />
        <details className="group flex flex-col gap-2">
          <summary className="text-fg-muted hover:text-fg cursor-pointer text-sm">
            Or set it up by hand
          </summary>
          <div className="flex flex-col gap-2 pt-2">
            <p className="text-caption text-fg-subtle">
              The CLI is one file with no dependencies. It runs on Node 22 and
              Bun.
            </p>
            <CodeBlock code={install} label="install commands" />
            <p className="text-caption text-fg-subtle">
              Add this to package.json, so bun translate and npm run translate
              work:
            </p>
            <CodeBlock code={script} label="package.json script" />
            <p className="text-caption text-fg-subtle">
              A CI step that fails when the files are behind Soroi Translate or
              a language has missing texts. Add --allow-missing to allow gaps.
            </p>
            <CodeBlock code={ci} label="CI step" />
          </div>
        </details>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">4. Every day</h3>
        <CodeBlock code={daily} label="commands" />
      </div>
    </div>
  );
}
