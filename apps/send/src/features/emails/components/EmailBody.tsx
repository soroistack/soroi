import { useState } from "react";
import { Button } from "@soroi/ui";
import { EmptyNote } from "~/ui/EmptyNote";

export function EmailBody({
  html,
  text,
}: {
  html: string | null;
  text: string | null;
}) {
  const [showText, setShowText] = useState(false);
  if (!html && !text) {
    return (
      <EmptyNote>
        Send deletes the content of an e-mail after 30 days.
      </EmptyNote>
    );
  }
  const asText = showText || !html;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold">Content</h2>
        {html && text ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowText(!showText)}
          >
            {asText ? "Show as designed" : "Show plain text"}
          </Button>
        ) : null}
      </div>
      {asText ? (
        <pre className="bg-surface/70 rounded-panel p-5 font-sans text-sm wrap-break-word whitespace-pre-wrap">
          {text}
        </pre>
      ) : (
        <iframe
          title="Content of the e-mail"
          sandbox=""
          referrerPolicy="no-referrer"
          srcDoc={html}
          className="rounded-panel h-128 w-full bg-white"
        />
      )}
    </section>
  );
}
