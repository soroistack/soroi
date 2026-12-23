import type {
  EmailContent,
  EmailSender,
} from "~/features/campaigns/render-email";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { Monitor, Smartphone } from "lucide-react";
import { renderEmail } from "~/features/campaigns/render-email";

const WIDTHS = [
  { id: "desktop", label: "Desktop", icon: Monitor, className: "w-full" },
  { id: "phone", label: "Phone", icon: Smartphone, className: "w-94" },
] as const;

export function EmailPreview({
  content,
  sender,
}: {
  content: EmailContent;
  sender: EmailSender;
}) {
  const [width, setWidth] = useState<(typeof WIDTHS)[number]["id"]>("desktop");
  const current = WIDTHS.find((item) => item.id === width)!;
  return (
    <section
      aria-label="Preview"
      className="flex min-w-0 flex-col gap-3 self-start lg:sticky lg:top-6"
    >
      <div className="flex items-end justify-between gap-4">
        <p className="min-w-0 truncate text-sm">
          <span className="font-semibold">
            {content.subject || "No subject yet"}
          </span>{" "}
          <span className="text-fg-muted">{content.previewText}</span>
        </p>
        <div className="bg-raised/70 rounded-control flex shrink-0 p-1">
          {WIDTHS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === width}
              onClick={() => setWidth(id)}
              className={cn(
                "rounded-chip flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-sm transition-colors",
                id === width
                  ? "bg-surface text-fg"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </div>
      <iframe
        title="Preview of the e-mail"
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={renderEmail(content, sender, "#").html}
        className={cn(
          "rounded-panel h-160 max-w-full self-center bg-white",
          current.className,
        )}
      />
    </section>
  );
}
