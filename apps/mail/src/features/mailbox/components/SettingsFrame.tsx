import type { ReactNode } from "react";
import type { KeyId } from "~/features/shortcuts/keys";
import { cn, PageHeader } from "@soroi/ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { useGoBack } from "~/features/shell/components/use-go-back";
import { focusOnOpen } from "~/features/shell/look";
import { HintBar } from "~/features/shortcuts/components/HintBar";
import { useKeys } from "~/features/shortcuts/use-keys";

const PAGES = [
  { to: "/mail/$box/settings", name: "General" },
  { to: "/mail/$box/settings/setup", name: "Gmail setup" },
] as const;

export function SettingsFrame({
  page,
  keys,
  children,
}: {
  page: (typeof PAGES)[number]["name"];
  keys: KeyId[];
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const params = { box: boxName(useBox()) };
  const go = (at: number) => () => void navigate({ to: PAGES[at]!.to, params });
  useKeys({ back: useGoBack(), previousTab: go(0), nextTab: go(1) });
  return (
    <>
      <div
        key={params.box}
        data-page
        ref={focusOnOpen}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto outline-none"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-8 pb-20 sm:px-6">
          <div className="flex flex-col gap-5">
            <PageHeader title="Settings" />
            <nav aria-label="Settings" className="-mx-3 flex gap-1">
              {PAGES.map(({ to, name }) => (
                <Link
                  key={to}
                  to={to}
                  params={params}
                  aria-current={name === page ? "page" : undefined}
                  className={cn(
                    "rounded-control flex h-9 items-center px-3 text-sm transition-colors",
                    name === page
                      ? "bg-raised text-fg font-medium"
                      : "text-fg-muted hover:bg-raised/60 hover:text-fg",
                  )}
                >
                  {name}
                </Link>
              ))}
            </nav>
          </div>
          {children}
        </div>
      </div>
      <HintBar ids={[...keys, "nextTab", "back"]} />
    </>
  );
}
