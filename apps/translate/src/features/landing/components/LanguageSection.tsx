import type { ReactNode } from "react";
import type { DemoLocale } from "~/features/landing/demo-project";
import type { SectionId } from "~/features/landing/page-texts";
import { useState } from "react";
import { TrailLink, TrailPage } from "@soroi/ui";
import { KeySheet } from "~/features/landing/components/KeySheet";
import { sectionTexts } from "~/features/landing/page-texts";
import { SectionLanguage } from "~/features/landing/section-language";

// A section the visitor can read in every language of the demo.
export function LanguageSection({
  id,
  back,
  next,
  side,
  children,
}: {
  id: SectionId;
  back: string;
  next: string;
  side: "left" | "right";
  children: ReactNode;
}) {
  const [locale, setLocale] = useState<DemoLocale>("en");
  const texts = sectionTexts[id][locale];
  return (
    <SectionLanguage.Provider
      value={{ sheetKey: `landing.${id}`, locale, onPick: setLocale }}
    >
      <TrailPage
        id={id}
        title={texts.title}
        text={texts.text}
        sheet={KeySheet}
        back={{ id: back, label: texts.back }}
        side={side}
        next={
          <>
            {texts.next} <TrailLink to={next}>{texts.link}</TrailLink>
          </>
        }
      >
        <div lang="en" className="contents">
          {children}
        </div>
      </TrailPage>
    </SectionLanguage.Provider>
  );
}
