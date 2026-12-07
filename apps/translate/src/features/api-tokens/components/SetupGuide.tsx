import { TokenSettings } from "~/features/api-tokens/components/TokenSettings";
import { SettingsSection } from "~/features/projects/components/SettingsSection";
import { accountUrl } from "~/platform/account-links";
import { CodeBlock } from "~/ui/CodeBlock";

export function SetupGuide({
  baseUrl,
  slug,
  sourceLocale,
}: {
  baseUrl: string;
  slug: string;
  sourceLocale: string;
}) {
  const install = `curl -fsSL ${baseUrl}/cli/translate.mjs -o scripts/translate.mjs
node scripts/translate.mjs init --url ${baseUrl} --project ${slug} --files src/locales/{locale}.json`;
  const script = `"scripts": { "translate": "node scripts/translate.mjs" }`;
  const daily = `echo "TRANSLATE_TOKEN=<token>" >> .env.local
bun translate pull                 # write ${sourceLocale}.json and the others
bun translate push -m "Why"        # send new keys from the files
bun translate pull --branch <name> # a feature's texts, on its git branch`;
  const ci = `- run: node scripts/translate.mjs check
  env:
    TRANSLATE_TOKEN: \${{ secrets.TRANSLATE_TOKEN }}`;

  return (
    <SettingsSection
      title="Connect the repo"
      description="The translate CLI is one file with no dependencies. It runs on Node 22 and Bun."
    >
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">1. Install</h3>
        <CodeBlock code={install} label="install commands" />
        <p className="text-caption text-fg-subtle">
          Add this to package.json, so bun translate and npm run translate work:
        </p>
        <CodeBlock code={script} label="package.json script" />
      </div>
      <TokenSettings slug={slug} title="2. Token" />
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">3. Every day</h3>
        <CodeBlock code={daily} label="commands" />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">4. CI</h3>
        <p className="text-caption text-fg-subtle">
          Fails when the files are behind Soroi Translate or a language has
          missing texts. Add --allow-missing to allow gaps. Save the CI token as
          the TRANSLATE_TOKEN secret.
        </p>
        <CodeBlock code={ci} label="CI step" />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">5. AI agents</h3>
        <p className="text-caption text-fg-subtle">
          Agents connect through the Soroi MCP in Soroi Account, not with a
          token. They add texts with a reason, like "Added 10 translations, task
          ABC-42", and the change log shows it.
        </p>
        <a
          href={accountUrl("/agents")}
          className="text-plasma self-start text-sm hover:underline"
        >
          AI agents
        </a>
      </div>
    </SettingsSection>
  );
}
