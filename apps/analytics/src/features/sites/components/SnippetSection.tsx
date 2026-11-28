import { snippet } from "~/features/sites/sites";
import { CopyButton } from "~/ui/CopyButton";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

function CodeLine({ code }: { code: string }) {
  return (
    <div className="rounded-control border-line bg-raised/60 flex items-start gap-2 border py-2 pr-1.5 pl-3">
      <code className="min-w-0 flex-1 py-1.5 font-mono text-xs leading-5 break-all">
        {code}
      </code>
      <CopyButton text={code} />
    </div>
  );
}

export function SnippetSection({
  siteId,
  baseUrl,
  domain,
}: {
  siteId: string;
  baseUrl: string;
  domain: string;
}) {
  return (
    <section className={`${panel} p-5 sm:p-6`}>
      <SectionHeader
        title="Install"
        description={
          <>
            Put this tag in the <code className="font-mono">&lt;head&gt;</code>{" "}
            of every page on {domain}. Page changes in single-page apps count by
            themselves.
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <CodeLine code={snippet(baseUrl, siteId)} />
        <p className="text-fg-subtle text-caption">
          The script skips localhost. Add{" "}
          <code className="font-mono">data-local</code> to the tag to test it on
          your machine.
        </p>
      </div>
    </section>
  );
}
