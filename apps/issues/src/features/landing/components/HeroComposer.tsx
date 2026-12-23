import type { HeroScene } from "~/features/landing/hero-script";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { StatusPicker } from "~/features/issues/components/StatusPicker";
import { ComposerMenu } from "~/features/landing/components/ComposerMenu";
import { demoOverview, sunday } from "~/features/landing/demo-workspace";
import { Avatar } from "~/ui/Avatar";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { Kbd } from "~/ui/Kbd";
import { toneDot } from "~/ui/tone-classes";

const nothing = () => undefined;
const people = demoOverview.members.filter((m) => m.id !== "you");

// The New issue dialog of the app, played by the scene.
export function HeroComposer({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-open={scene.writing || undefined}
      className="issues-composer rounded-panel bg-surface shadow-menu flex flex-col gap-5 p-5 sm:p-6"
    >
      <div className="flex items-start justify-between">
        <p className="font-display text-lg font-medium tracking-tight">
          New issue
        </p>
        <Icon name="cross" className="text-fg-subtle mt-1.5 size-4" />
      </div>
      <p className="font-display text-xl font-medium tracking-tight">
        {sunday.title.slice(0, scene.typed)}
        <span className="trail-caret" />
        {scene.typed === 0 ? (
          <span className="text-fg-subtle absolute">Issue title</span>
        ) : null}
        <span className="invisible">{sunday.title.slice(scene.typed)}</span>
      </p>
      <p className="text-fg-subtle min-h-10 text-sm sm:min-h-16">
        Add a description…
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPicker
          states={demoOverview.states}
          value="todo"
          onChange={nothing}
        />
        <PriorityPicker value={0} onChange={nothing} />
        <span className="relative">
          <AssigneePicker
            members={demoOverview.members}
            value={scene.assigned ? "liis" : null}
            onChange={nothing}
            viewerId=""
          />
          {scene.menu === "assignee" ? (
            <ComposerMenu
              title="Assignee"
              picked="liis"
              items={people.map((m) => ({
                id: m.id,
                name: m.name ?? m.email,
                icon: <Avatar user={m} />,
              }))}
            />
          ) : null}
        </span>
        <span className="relative">
          <LabelsPicker
            labels={demoOverview.labels}
            value={scene.labeled ? ["bug"] : []}
            onChange={nothing}
          />
          {scene.menu === "label" ? (
            <ComposerMenu
              title="Labels"
              picked="bug"
              items={demoOverview.labels.map((l) => ({
                id: l.id,
                name: l.name,
                icon: (
                  <span className={`size-2 rounded-full ${toneDot[l.tone]}`} />
                ),
              }))}
            />
          ) : null}
        </span>
      </div>
      <div className="flex items-center justify-end gap-3">
        <span className="hidden items-center gap-1 sm:inline-flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>Shift</Kbd>
          <Kbd>Enter</Kbd>
        </span>
        <Button
          disabled={scene.typed === 0}
          className={scene.pressed === "create" ? "issues-pressed" : ""}
        >
          Create and stay
        </Button>
        <Button
          variant="primary"
          disabled={scene.typed === 0}
          className="max-sm:hidden"
        >
          Create and open
        </Button>
      </div>
    </div>
  );
}
