import type { HeroScene } from "~/features/landing/hero-script";
import { Plus } from "lucide-react";
import { HeroCell } from "~/features/landing/components/HeroCell";
import { HeroRows } from "~/features/landing/components/HeroRows";
import { HeroSave } from "~/features/landing/components/HeroSave";
import {
  demoKeys,
  demoProject,
  toSheetRow,
} from "~/features/landing/demo-project";
import { button, COMMAND } from "~/features/landing/hero-script";
import { Button } from "~/ui/Button";

const rows = demoKeys
  .filter((row) => row.key.startsWith("boats."))
  .map(toSheetRow);

export function HeroSheet({ scene }: { scene: HeroScene }) {
  return (
    <div className="tr-panel rounded-panel bg-surface shadow-menu flex min-w-0 flex-col">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <span className="font-display text-lg font-medium tracking-tight">
          {demoProject.name}
        </span>
        <span className="text-fg-subtle text-caption max-sm:hidden">
          {demoKeys.length - (scene.row ? 0 : 1)} keys
        </span>
        <Button
          size="sm"
          className={scene.pressed ? "ml-auto scale-90" : "ml-auto"}
        >
          <Plus />
          New key
        </Button>
      </div>
      <HeroRows rows={rows} />
      <div data-on={scene.row || undefined} className="tr-new">
        <p className="text-caption px-2 font-mono sm:px-3 lg:px-6 lg:leading-7">
          booking.button
        </p>
        <HeroCell code="en" text={button.en} writer="Jaan Tamm" source="Web" />
        <HeroCell
          code="et"
          text={button.et.slice(0, scene.typed)}
          editing={scene.editing}
          pending={scene.typed > 0 && scene.save !== "saved"}
          writer={scene.save === "saved" ? "Liis Tamm" : null}
          source="Web"
        >
          <HeroSave
            open={scene.save === "open" || scene.save === "pressed"}
            pressed={scene.save === "pressed"}
          />
        </HeroCell>
        <HeroCell
          code="fi"
          text={scene.agent ? button.fi : ""}
          writer={scene.agent ? "Liis's agent" : null}
          source="MCP"
        />
      </div>
      <div data-sheet="pull" className="tr-pull mt-auto px-4 py-3 sm:px-6">
        <p
          data-link="button"
          className="flex h-9 items-center gap-3 font-mono text-sm"
        >
          <span className="text-fg-subtle">$</span>
          <span className="whitespace-nowrap">
            {COMMAND.slice(0, scene.command)}
            {scene.pulled ? null : <span className="trail-caret" />}
          </span>
          <span
            data-on={scene.pulled || undefined}
            className="tr-output-line text-fg-muted ml-auto truncate"
          >
            Pulled {demoProject.name}.
          </span>
        </p>
      </div>
    </div>
  );
}
