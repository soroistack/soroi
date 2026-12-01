import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { CHANNELS } from "~/features/export/formats";
import { utmLink } from "~/features/export/utm";

export function UtmLinks({ link, title }: { link: string; title: string }) {
  const rows = (Object.keys(CHANNELS) as (keyof typeof CHANNELS)[]).map(
    (channel) => ({
      channel,
      url: utmLink(link, channel, title),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Links with tracking</h2>
        <p className="text-fg-subtle text-caption">
          Use one link per channel. Soroi Analytics and Google Analytics then
          show where the visits come from.
        </p>
      </div>
      {link ? (
        <ul className="rounded-panel border-line bg-surface divide-line divide-y border">
          {rows.map((row) => (
            <li
              key={row.channel}
              className="flex items-center gap-4 px-4 py-2.5"
            >
              <span className="w-24 shrink-0 text-sm font-medium">
                {CHANNELS[row.channel]}
              </span>
              <code className="text-fg-muted min-w-0 flex-1 truncate font-mono text-xs">
                {row.url ?? "Not a valid link"}
              </code>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Copy the ${CHANNELS[row.channel]} link`}
                disabled={!row.url}
                onClick={() =>
                  void navigator.clipboard
                    .writeText(row.url ?? "")
                    .then(() => toast.success("Link copied."))
                }
              >
                <Copy className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted text-sm">
          Add a link to the post to get tracked links.
        </p>
      )}
    </section>
  );
}
