import type { View } from "~/features/views/days";
import { Button, cn } from "@soroi/ui";
import {
  ChevronLeft,
  ChevronRight,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from "lucide-react";
import { VIEWS } from "~/features/views/days";

const viewKeys: Record<View, string> = { day: "D", week: "W", month: "M" };

export function Toolbar({
  title,
  view,
  onToday,
  onStep,
  onView,
  onNew,
  onCalendars,
  sideHidden,
  onSide,
}: {
  title: string;
  view: View;
  onToday: () => void;
  onStep: (direction: 1 | -1) => void;
  onView: (view: View) => void;
  onNew: () => void;
  onCalendars: () => void;
  sideHidden: boolean;
  onSide: () => void;
}) {
  return (
    <div className="border-line flex flex-wrap items-center gap-1.5 border-b px-3 py-2.5 sm:gap-2 sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        aria-label={sideHidden ? "Show side area" : "Hide side area"}
        title={sideHidden ? "Show side area (S)" : "Hide side area (S)"}
        onClick={onSide}
        className="hidden md:inline-flex"
      >
        {sideHidden ? <PanelLeftOpen /> : <PanelLeftClose />}
      </Button>
      <Button
        size="sm"
        onClick={onToday}
        title="Today (T)"
        className="px-2.5 sm:px-3"
      >
        Today
      </Button>
      <div className="flex items-center sm:gap-0.5">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Back"
          title="Back (←)"
          onClick={() => onStep(-1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Forward"
          title="Forward (→)"
          onClick={() => onStep(1)}
        >
          <ChevronRight />
        </Button>
      </div>
      <h1 className="font-display order-first w-full min-w-0 truncate text-base font-medium tracking-tight sm:order-none sm:w-auto sm:flex-1 sm:text-lg">
        {title}
      </h1>
      <Button
        variant="ghost"
        size="sm"
        aria-label="Calendars"
        onClick={onCalendars}
        className="ml-auto px-2 sm:ml-0 sm:px-3 md:hidden"
      >
        <ListChecks />
        <span className="hidden sm:inline">Calendars</span>
      </Button>
      <div
        role="tablist"
        aria-label="View"
        className="bg-raised/70 rounded-control flex p-0.5"
      >
        {VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={view === item}
            title={`${item[0]!.toUpperCase()}${item.slice(1)} (${viewKeys[item]})`}
            onClick={() => onView(item)}
            className={cn(
              "rounded-chip text-caption h-7 cursor-pointer px-2 font-medium capitalize transition-colors sm:px-3",
              view === item
                ? "bg-surface text-fg shadow-sm"
                : "text-fg-subtle hover:text-fg",
            )}
          >
            {item}
          </button>
        ))}
      </div>
      <Button
        variant="primary"
        size="sm"
        onClick={onNew}
        title="New event or task (C)"
        aria-label="New event or task"
        className="px-2 sm:px-3"
      >
        <Plus />
        <span className="hidden sm:inline">New</span>
      </Button>
    </div>
  );
}
