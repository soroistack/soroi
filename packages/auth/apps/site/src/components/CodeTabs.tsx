import { type KeyboardEvent, useId, useRef, useState } from "react";
import { snippets } from "virtual:snippets";

type Tab = { label: string; snippet: string };

export function CodeTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const id = useId();
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const target =
      event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : step ? (active + step + tabs.length) % tabs.length : null;
    if (target === null) return;
    event.preventDefault();
    setActive(target);
    buttons.current[target]?.focus();
  }

  return (
    <div className="code-panel min-w-0 overflow-hidden rounded-lg border border-rule bg-surface">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-rule px-2 py-1.5"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.snippet}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            className="shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap text-muted transition-colors duration-150 hover:text-ink aria-selected:bg-raised aria-selected:text-ink aria-selected:shadow-sm"
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="grid">
        {tabs.map((tab, index) => (
          <div
            key={tab.snippet}
            role="tabpanel"
            id={`${id}-panel-${index}`}
            aria-labelledby={`${id}-tab-${index}`}
            tabIndex={0}
            className={`col-start-1 row-start-1 min-w-0 ${index === active ? "" : "invisible"}`}
            dangerouslySetInnerHTML={{ __html: snippets[tab.snippet].html }}
          />
        ))}
      </div>
    </div>
  );
}
