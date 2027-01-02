import type { KeyboardEvent } from "react";
import type { DemoMail } from "~/features/landing/demo-mail";
import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { DemoRow } from "~/features/landing/components/DemoRow";
import { ADDRESSES, DEMO_MAIL } from "~/features/landing/demo-mail";

const TABS = [
  { box: null, name: "All" },
  ...ADDRESSES.map(({ box, address }) => ({ box, name: address })),
];

const pill =
  "rounded-control flex h-9 cursor-pointer items-center gap-2 px-3 text-sm transition-colors duration-150 disabled:cursor-default disabled:opacity-40";

export function ListDemo() {
  const list = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(0);
  const [cursor, setCursor] = useState(DEMO_MAIL[0]!.id);
  const [archived, setArchived] = useState<string[]>([]);
  const box = TABS[tab]!.box;
  const isHere = (mail: DemoMail) => !box || mail.box === box;
  const mails = DEMO_MAIL.filter(
    (mail) => isHere(mail) && !archived.includes(mail.id),
  );
  const at = Math.max(
    0,
    mails.findIndex((mail) => mail.id === cursor),
  );

  function move(step: 1 | -1) {
    const next = mails[at + step];
    if (next) setCursor(next.id);
  }

  function archive() {
    const mail = mails[at];
    if (!mail) return;
    setArchived([...archived, mail.id]);
    setCursor((mails[at + 1] ?? mails[at - 1])?.id ?? "");
  }

  function undo() {
    const last = archived.at(-1);
    if (!last) return;
    setArchived(archived.slice(0, -1));
    setCursor(last);
  }

  const actions: Record<string, () => void> = {
    "1": () => setTab(0),
    "2": () => setTab(1),
    "3": () => setTab(2),
    j: () => move(1),
    arrowdown: () => move(1),
    k: () => move(-1),
    arrowup: () => move(-1),
    e: archive,
    z: undo,
  };

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const action = actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  }

  return (
    <div
      ref={list}
      tabIndex={0}
      role="group"
      aria-label="A mail list that listens to the keys 1, 2, 3, J, K, E and Z"
      onKeyDown={onKeyDown}
      className="mail-list bg-canvas rounded-panel flex flex-col gap-3 p-2 sm:p-4"
    >
      <div className="flex flex-wrap gap-1">
        {TABS.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            aria-pressed={index === tab}
            onClick={() => setTab(index)}
            className={cn(
              pill,
              index === tab
                ? "bg-raised text-fg"
                : "text-fg-muted hover:bg-raised/60 hover:text-fg",
            )}
          >
            <kbd className="text-fg-subtle text-2xs font-mono">{index + 1}</kbd>
            {name}
          </button>
        ))}
      </div>
      <ul className="mail-rows flex flex-col gap-0.5">
        {mails.map((mail, index) => (
          <li key={mail.id}>
            <button
              type="button"
              tabIndex={-1}
              aria-current={index === at || undefined}
              onClick={() => {
                setCursor(mail.id);
                list.current?.focus();
              }}
              className="w-full cursor-pointer text-left"
            >
              <DemoRow mail={mail} active={index === at} />
            </button>
          </li>
        ))}
        {mails.length === 0 && (
          <li className="text-fg-muted m-auto text-center">
            All done. Press Z to get the mail back.
          </li>
        )}
      </ul>
      <div className="text-fg-muted flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={archive}
          disabled={mails.length === 0}
          className={cn(pill, "hover:bg-raised/60 hover:text-fg")}
        >
          Archive <kbd className="text-2xs font-mono">E</kbd>
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={archived.length === 0}
          className={cn(pill, "hover:bg-raised/60 hover:text-fg")}
        >
          Undo <kbd className="text-2xs font-mono">Z</kbd>
        </button>
        <span className="ml-auto px-3 text-sm max-sm:hidden">
          <kbd className="text-2xs font-mono">J</kbd> and{" "}
          <kbd className="text-2xs font-mono">K</kbd> move
        </span>
      </div>
    </div>
  );
}
