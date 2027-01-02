import type { HeroKey, HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { DemoRow } from "~/features/landing/components/DemoRow";
import { ADDRESSES, DEMO_MAIL, JUICE } from "~/features/landing/demo-mail";

const KEYS: { id: HeroKey; keys: string; label: string }[] = [
  { id: "down", keys: "J", label: "Next" },
  { id: "open", keys: "Enter", label: "Open" },
  { id: "reply", keys: "R", label: "Reply" },
  { id: "send", keys: "Ctrl Enter", label: "Send" },
];

export function HeroList({ scene }: { scene: HeroScene }) {
  const mails = DEMO_MAIL.map((mail) =>
    mail === JUICE && scene.open ? { ...mail, unread: false } : mail,
  );
  const unread = (box?: number) =>
    mails.filter((mail) => mail.unread && (!box || mail.box === box)).length;
  const tabs = [
    { name: "All", count: unread() },
    ...ADDRESSES.map(({ box, address }) => ({
      name: address,
      count: unread(box),
    })),
  ];
  return (
    <div
      data-sheet="hub"
      className="rounded-panel bg-canvas shadow-menu flex flex-col gap-3 p-2 sm:p-4"
    >
      <ul className="flex gap-1 overflow-hidden text-sm whitespace-nowrap">
        {tabs.map((tab, index) => (
          <li
            key={tab.name}
            className={cn(
              "rounded-control flex h-9 items-center gap-2 px-3",
              index === 0 ? "bg-raised text-fg" : "text-fg-muted",
            )}
          >
            <span className="text-fg-subtle text-2xs font-mono">
              {index + 1}
            </span>
            {tab.name}
            {tab.count > 0 && (
              <span className="text-accent text-2xs font-mono font-medium">
                {tab.count}
              </span>
            )}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-0.5">
        {mails.map((mail, index) => (
          <li key={mail.id}>
            <DemoRow
              mail={mail}
              active={index === scene.cursor}
              link={mail.id === JUICE.id ? "open" : undefined}
            />
          </li>
        ))}
      </ul>
      <p className="text-fg-muted flex flex-wrap justify-center gap-x-2 text-sm">
        {KEYS.map(({ id, keys, label }) => (
          <span
            key={id}
            data-pressed={scene.pressed === id || undefined}
            className="mail-key"
          >
            <kbd className="text-2xs font-mono">{keys}</kbd>
            {label}
          </span>
        ))}
      </p>
    </div>
  );
}
