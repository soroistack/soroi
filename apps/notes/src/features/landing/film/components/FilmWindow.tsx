import type { FilmScene } from "~/features/landing/film/film-script";
import { appLogos, soroiLogo } from "@soroi/suite";
import { Avatar, Button, cn, Kbd } from "@soroi/ui";
import {
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  FileText,
  Globe,
  ImagePlus,
  LayoutGrid,
  Plus,
  Search,
  Share,
  Trash2,
} from "lucide-react";
import { pageTitles } from "~/features/landing/demo-pages";
import { FilmPage } from "~/features/landing/film/components/FilmPage";
import { FilmShareDialog } from "~/features/landing/film/components/FilmShareDialog";
import { linkedPage } from "~/features/landing/film/film-script";
import { SaveStatus } from "~/features/pages/components/SaveStatus";

const now = new Date(0);

// The signed-in app as a picture that moves. It uses the app's own parts and styles, but no data.
export function FilmWindow({ scene }: { scene: FilmScene }) {
  const onWeekend = scene.page === "weekend";
  const title = onWeekend ? scene.title || "Untitled" : linkedPage.title;
  const titles = [scene.title || "Untitled", ...pageTitles.slice(1)];
  return (
    <div className="film-window">
      <div className="border-line flex h-14 shrink-0 items-center gap-3 border-b px-6">
        <img src={soroiLogo} alt="" className="size-7 rounded-md" />
        <img src={appLogos.notes} alt="" className="size-6 rounded-md" />
        <span className="font-display text-base font-medium tracking-tight">
          Soroi Notes
        </span>
        <span className="text-line-strong">/</span>
        <span className="flex items-center gap-1.5 px-2 text-sm font-medium">
          Tamm family
          <ChevronsUpDown className="text-fg-subtle size-3.5" />
        </span>
        <span className="rounded-control border-line-strong bg-raised/50 text-fg-subtle ml-auto flex h-8 items-center gap-2 border pr-1.5 pl-2.5 text-sm">
          <Search className="size-3.5" />
          Find a page
          <Kbd>⌘K</Kbd>
        </span>
        <LayoutGrid className="text-fg-subtle size-4" />
        <Avatar name="Mari Tamm" email={null} color="rose" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="border-line bg-surface/50 flex w-64 shrink-0 flex-col gap-2 border-r px-3 py-4">
          <span className="text-fg-muted flex items-center gap-2 px-2.5 py-1.5 text-sm font-medium">
            <CircleCheck className="text-fg-subtle size-3.5" />
            <span className="flex-1">Tasks</span>
            <span className="text-fg-subtle text-caption">5</span>
          </span>
          <span className="mt-2 flex h-8 items-center gap-2 pr-2.5 pl-2.5 text-sm font-medium">
            Pages
            <span className="text-fg-subtle text-caption flex-1">8</span>
            <Plus className="text-fg-muted size-4" />
          </span>
          <span className="flex flex-col gap-px">
            {titles.map((name, i) => {
              const active = i === (onWeekend ? 0 : 1);
              return (
                <span
                  key={i}
                  className={cn(
                    "rounded-control flex items-center gap-2 px-2.5 py-1.5 text-sm",
                    active ? "bg-raised text-fg" : "text-fg-muted",
                  )}
                >
                  <FileText
                    className={cn(
                      "size-3.5 shrink-0",
                      active ? "text-accent" : "text-fg-subtle",
                    )}
                  />
                  <span className="flex-1 truncate">{name}</span>
                  {i === 0 && scene.shared ? (
                    <Globe className="text-accent size-3" />
                  ) : null}
                </span>
              );
            })}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-10 py-8">
          <div className="flex min-h-8 items-center gap-3 px-1">
            <span className="flex items-center gap-1.5 text-sm">
              <span className="text-fg-subtle">Pages</span>
              <ChevronRight className="text-fg-subtle size-3.5" />
              <span className="font-medium">{title}</span>
            </span>
            <SaveStatus
              state={scene.saving ? "saving" : "saved"}
              updatedAt={now}
              now={now}
            />
            <span className="ml-auto flex items-center gap-0.5">
              <Button variant="ghost" size="sm">
                <ImagePlus />
                Image
              </Button>
              <Button variant="ghost" size="sm">
                {scene.shared && onWeekend ? (
                  <Globe className="text-accent" />
                ) : (
                  <Share />
                )}
                {scene.shared && onWeekend ? "Shared" : "Share"}
              </Button>
              <Button variant="ghost" size="sm">
                <Trash2 />
                Delete
              </Button>
            </span>
          </div>
          <FilmPage scene={scene} />
        </div>
      </div>
      {scene.dialog ? <FilmShareDialog shared={scene.shared} /> : null}
    </div>
  );
}
