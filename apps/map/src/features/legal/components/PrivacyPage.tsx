import { appLogos } from "@soroi/suite";
import { PRIVACY } from "~/features/legal/privacy-content";

export function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-20 px-4 py-16">
      {PRIVACY.map((text) => (
        <article
          key={text.lang}
          id={text.lang}
          lang={text.lang}
          className="flex flex-col gap-8"
        >
          {text.lang === "en" ? (
            <div className="flex items-center justify-between">
              <img src={appLogos.map} alt="" className="size-10 rounded-lg" />
              <a
                href="#et"
                className="text-fg-muted hover:text-fg transition-colors"
              >
                Eesti keeles
              </a>
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-title font-medium tracking-tight">
              {text.title}
            </h1>
            <p className="text-fg-muted">{text.lead}</p>
          </div>
          {text.sections.map((section) => (
            <section key={section.title} className="flex flex-col gap-2">
              <h2 className="font-display text-lg font-medium tracking-tight">
                {section.title}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-fg-muted">
                  {paragraph}
                </p>
              ))}
              {section.list ? (
                <ul className="text-fg-muted flex list-disc flex-col gap-1 pl-5">
                  {section.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>
      ))}
    </main>
  );
}
