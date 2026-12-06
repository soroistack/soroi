import type { ViewportId } from "~/features/prototypes/prototypes";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Copy,
  Download,
  Monitor,
  Smartphone,
  Tablet,
  Laptop,
} from "lucide-react";
import { ScaledFrame } from "~/features/frames/components/ScaledFrame";
import { frameUrl } from "~/features/frames/frames";
import { portablePrompt } from "~/features/prompts/prompts";
import { fileNameOf, viewportWidth } from "~/features/prototypes/prototypes";
import { copyText, downloadHtml } from "~/features/sharing/clipboard";
import { SharedHeader } from "~/features/sharing/components/SharedHeader";
import { Segmented } from "~/features/tweak/components/Segmented";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function SharedOptionView({
  token,
  optionId,
  viewport,
}: {
  token: string;
  optionId: string;
  viewport: ViewportId;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(
    trpc.prototypes.shared.queryOptions({ token }),
  );
  const { data: full } = useQuery(
    trpc.prototypes.sharedOption.queryOptions({ token, optionId }),
  );
  const option = data.options.find((item) => item.id === optionId);
  const width = viewportWidth(viewport);
  if (!option) return null;

  return (
    <div className="flex h-dvh flex-col">
      <SharedHeader>
        <Button
          size="sm"
          variant="ghost"
          disabled={!full}
          onClick={() => full && copyText(full.html, "HTML copied")}
        >
          <Copy />
          Copy HTML
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!full}
          onClick={() =>
            full &&
            copyText(
              portablePrompt({
                title: data.title,
                brief: data.brief,
                optionName: option.name,
                html: full.html,
              }),
              "Prompt with the HTML copied. Paste it into any AI chat.",
            )
          }
        >
          Copy for any AI
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title="Download .html"
          disabled={!full}
          onClick={() =>
            full && downloadHtml(full.html, fileNameOf(data.title, option.name))
          }
        >
          <Download />
        </Button>
      </SharedHeader>
      <div className="flex items-center gap-3 px-4 py-2">
        <Link
          to="/s/$token"
          params={{ token }}
          className="text-fg-muted hover:text-fg flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          {data.title}
        </Link>
        <span className="text-sm font-medium">{option.name}</span>
        <div className="ml-auto w-40">
          <Segmented
            label="Screen width"
            value={viewport}
            options={[
              { value: "desktop", label: "Desktop 1440", icon: <Monitor /> },
              { value: "laptop", label: "Laptop 1180", icon: <Laptop /> },
              { value: "tablet", label: "Tablet 768", icon: <Tablet /> },
              { value: "phone", label: "Phone 390", icon: <Smartphone /> },
            ]}
            onChange={(w) =>
              void navigate({ to: ".", search: { w }, replace: true })
            }
          />
        </div>
      </div>
      <div className="bg-board flex min-h-0 flex-1 justify-center p-4">
        <div className="size-full" style={{ maxWidth: width }}>
          <ScaledFrame
            key={width}
            src={frameUrl(option.id, option.version, token)}
            title={option.name}
            width={width}
            interactive
            className="shadow-panel size-full rounded-sm"
          />
        </div>
      </div>
    </div>
  );
}
