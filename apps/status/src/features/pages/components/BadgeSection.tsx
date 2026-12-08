import { useState } from "react";
import { Button } from "@soroi/ui";
import { Check, Copy } from "lucide-react";
import { badgeUrl, publicPageUrl } from "~/features/pages/public-url";

export function BadgeSection({
  slug,
  title,
  published,
}: {
  slug: string;
  title: string;
  published: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const code = `<a href="${publicPageUrl(slug)}"><img src="${badgeUrl(slug)}" alt="${title.replace(/"/g, "&quot;")} status" height="20"></a>`;

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-medium tracking-tight">
        Badge for your site
      </h2>
      <div className="rounded-panel bg-surface/70 flex flex-col gap-4 p-5">
        {published ? (
          <img src={badgeUrl(slug)} alt="" height={20} className="h-5 w-fit" />
        ) : (
          <p className="text-fg-muted text-sm">
            The badge shows after you publish the page.
          </p>
        )}
        <div className="rounded-control bg-raised/70 flex items-start gap-3 py-2 pr-2 pl-3">
          <code className="text-fg-muted text-caption min-w-0 flex-1 font-mono break-all">
            {code}
          </code>
          <Button
            size="icon"
            variant="ghost"
            onClick={copy}
            aria-label="Copy the badge code"
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>
      </div>
    </section>
  );
}
