import type { ReactNode } from "react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cn } from "~/ui/class-names";

interface TabsProps<TValue extends string> {
  tabs: readonly { value: TValue; label: ReactNode; content: ReactNode }[];
  value?: TValue;
  defaultValue?: TValue;
  onValueChange?: (value: TValue) => void;
  className?: string;
}

export function Tabs<TValue extends string>({
  tabs,
  value,
  defaultValue,
  onValueChange,
  className,
}: TabsProps<TValue>) {
  return (
    <BaseTabs.Root
      value={value}
      defaultValue={defaultValue ?? tabs[0]?.value}
      onValueChange={(next: TValue) => onValueChange?.(next)}
      className={cn("flex flex-col gap-5", className)}
    >
      <BaseTabs.List className="border-line relative flex [scrollbar-width:none] gap-1 overflow-x-auto border-b">
        {tabs.map((tab) => (
          <BaseTabs.Tab
            key={tab.value}
            value={tab.value}
            className="text-fg-muted hover:text-fg focus-visible:rounded-chip focus-visible:outline-ion data-active:text-fg relative h-10 shrink-0 cursor-pointer px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          >
            {tab.label}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="bg-ion absolute bottom-[-1px] left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full shadow-[0_0_10px_var(--color-ion)] transition-[translate,width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]" />
      </BaseTabs.List>
      {tabs.map((tab) => (
        <BaseTabs.Panel
          key={tab.value}
          value={tab.value}
          className="outline-none"
        >
          {tab.content}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  );
}
