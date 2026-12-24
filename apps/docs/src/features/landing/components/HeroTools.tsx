import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import {
  ChevronDown,
  Download,
  FileText,
  Image,
  List,
  Printer,
  SeparatorHorizontal,
  Table,
} from "lucide-react";
import { SaveStatus } from "~/features/documents/components/SaveStatus";
import { MenuRow } from "~/features/editor/components/MenuRow";
import { ToolbarButton } from "~/features/editor/components/ToolbarButton";
import { ToolbarSelect } from "~/features/editor/components/ToolbarSelect";
import { OFFER_TITLE } from "~/features/landing/demo-offer";

const now = new Date(0);
const nothing = () => undefined;
const STYLES = [
  { value: "paragraph", label: "Normal text" },
  { value: "h1", label: "Heading 1" },
  { value: "h2", label: "Heading 2" },
];

// The toolbar of the app while the film writes. The tool in use lights up.
export function HeroTools({ scene }: { scene: HeroScene }) {
  return (
    <div
      inert
      className="rounded-panel bg-surface shadow-menu relative flex flex-col gap-3 p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="truncate font-medium">{OFFER_TITLE}</span>
        <SaveStatus
          state={scene.saving ? "saving" : "saved"}
          updatedAt={now}
          now={now}
        />
      </div>
      <div className="flex items-center gap-0.5">
        <ToolbarSelect
          label="Text style"
          value={scene.block}
          options={STYLES}
          onChange={nothing}
          className={cn(
            "mr-auto w-28 min-w-0 transition-colors duration-200",
            scene.block !== "paragraph" && "bg-accent/12 text-accent",
          )}
        />
        <ToolbarButton
          label="Bulleted list"
          active={scene.tool === "list"}
          onClick={nothing}
        >
          <List />
        </ToolbarButton>
        <ToolbarButton
          label="Image"
          active={scene.tool === "image"}
          onClick={nothing}
        >
          <Image />
        </ToolbarButton>
        <ToolbarButton
          label="Table"
          active={scene.tool === "table"}
          onClick={nothing}
        >
          <Table />
        </ToolbarButton>
        <span className="flex sm:max-md:hidden">
          <ToolbarButton label="Page break" onClick={nothing}>
            <SeparatorHorizontal />
          </ToolbarButton>
        </span>
        <span
          className={cn(
            "rounded-chip text-fg-muted flex h-8 items-center gap-1 px-1.5 transition-colors duration-200",
            scene.menu && "bg-raised text-fg",
          )}
        >
          <Download className="size-4" />
          <ChevronDown className="size-3 sm:max-md:hidden" />
        </span>
      </div>
      <div
        data-open={scene.menu || undefined}
        className="docs-menu rounded-control bg-surface shadow-menu min-w-44 p-1.5"
      >
        <div
          className={cn(
            "rounded-chip transition-colors duration-150",
            scene.picked === "docx" && "bg-raised",
          )}
        >
          <MenuRow onSelect={nothing}>
            <FileText />
            Word (.docx)
          </MenuRow>
        </div>
        <div
          className={cn(
            "rounded-chip transition-colors duration-150",
            scene.picked === "pdf" && "bg-raised",
          )}
        >
          <MenuRow onSelect={nothing}>
            <Printer />
            PDF or print
          </MenuRow>
        </div>
      </div>
    </div>
  );
}
