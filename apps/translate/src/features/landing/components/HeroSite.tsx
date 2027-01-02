import type { CSSProperties } from "react";
import type { DemoLocale } from "~/features/landing/demo-project";
import {
  demoKeys,
  demoProject,
  LOCALES,
} from "~/features/landing/demo-project";
import { BAY, siteStyle } from "~/features/landing/demo-site";
import { button } from "~/features/landing/hero-script";

const FACTS = ["boats.rowing", "boats.kayak", "boats.canoe", "safety.vests"];

export function HeroSite({ locale }: { locale: DemoLocale }) {
  const text = (key: string) =>
    demoKeys.find((row) => row.key === key)?.values[locale];
  const updated = locale === "et";
  return (
    <div
      data-sheet="hub"
      style={siteStyle as CSSProperties}
      className="tr-site rounded-panel shadow-menu flex min-w-0 flex-col overflow-hidden"
    >
      <div className="flex h-14 items-center gap-1 px-5">
        <span className="mr-auto text-lg">{demoProject.name}</span>
        {LOCALES.map(({ code }) => (
          <span
            key={code}
            data-on={code === locale || undefined}
            className="tr-language rounded-control grid h-8 w-9 place-items-center text-sm uppercase"
          >
            {code}
          </span>
        ))}
      </div>
      <div
        aria-hidden
        className="tr-bay"
        dangerouslySetInnerHTML={{ __html: BAY }}
      />
      <div lang={locale} className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-6">
        <div
          key={locale}
          data-fresh={updated || undefined}
          className="tr-site-page flex flex-col gap-4"
        >
          <p className="text-2xl leading-8">{text("home.title")}</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-base">
            {FACTS.map((key) => (
              <li key={key}>{text(key)}</li>
            ))}
          </ul>
        </div>
        <div className="relative mt-auto h-12 self-start">
          <span data-sheet="button" className="tr-button-end" />
          {updated ? (
            <span
              data-fresh
              className="tr-button tr-site-page flex h-12 items-center px-6 text-lg"
            >
              {button.et}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
