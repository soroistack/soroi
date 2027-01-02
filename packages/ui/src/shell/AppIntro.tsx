import type { SuiteAppId } from "@soroi/suite";
import { useEffect, useRef, useState } from "react";
import { suiteApp } from "@soroi/suite";
import { useLocation } from "@tanstack/react-router";

import type { LandingShot } from "../landing/landing-shot";
import { Button } from "../buttons/Button";
import { cn } from "../class-names";

let closed = false;

export function AppIntro({
  app,
  firstOpen,
  home = "/",
  description,
  features,
  shot,
  onDone,
}: {
  app: SuiteAppId;
  firstOpen: boolean;
  home?: string;
  description: string;
  features: [name: string, text: string][];
  shot?: LandingShot;
  onDone: () => Promise<unknown>;
}) {
  const path = useLocation({
    select: (location) => location.pathname + location.searchStr,
  });
  const [pathname] = path.split("?");
  const [homePathname] = home.split("?");
  const [open, setOpen] = useState(firstOpen && !closed && path === home);
  const shown = open && pathname === homePathname;
  const intro = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shown) return;
    function keepFromHiddenPage(event: KeyboardEvent) {
      const target = event.target as Element;
      const onIntroOrHiddenPage =
        intro.current?.contains(target) ||
        target === document.body ||
        target.closest("main");
      if (onIntroOrHiddenPage && !event.metaKey && !event.ctrlKey)
        event.stopPropagation();
    }
    window.addEventListener("keydown", keepFromHiddenPage, true);
    return () =>
      window.removeEventListener("keydown", keepFromHiddenPage, true);
  }, [shown]);

  if (!shown) return null;

  const { name } = suiteApp(app);

  function close() {
    closed = true;
    setOpen(false);
    void onDone();
  }

  return (
    <div
      ref={intro}
      role="dialog"
      aria-label={`About Soroi ${name}`}
      className="bg-canvas fixed inset-0 z-39 overflow-y-auto pt-14"
    >
      <div
        className={cn(
          "mx-auto grid min-h-full content-center items-center gap-10 px-5 py-10 sm:px-8",
          shot ? "max-w-6xl lg:grid-cols-[2fr_3fr] lg:gap-14" : "max-w-xl",
        )}
      >
        <div className="flex flex-col items-start gap-7">
          <div className="flex flex-col gap-4">
            <h1 className="font-display text-3xl font-medium tracking-tight">
              Soroi {name}
            </h1>
            <p className="text-fg-muted text-lg leading-7 text-pretty">
              {description}
            </p>
          </div>
          <dl className="flex flex-col gap-4">
            {features.map(([title, text]) => (
              <div key={title}>
                <dt className="font-medium">{title}</dt>
                <dd className="text-fg-muted text-pretty">{text}</dd>
              </div>
            ))}
          </dl>
          <Button variant="primary" autoFocus onClick={close}>
            Open {name}
          </Button>
        </div>
        {shot ? (
          <picture>
            <source srcSet={shot.dark} media="(prefers-color-scheme: dark)" />
            <img
              src={shot.light}
              alt=""
              width={shot.width}
              height={shot.height}
              className="shadow-menu rounded-panel h-auto w-full"
            />
          </picture>
        ) : null}
      </div>
    </div>
  );
}
