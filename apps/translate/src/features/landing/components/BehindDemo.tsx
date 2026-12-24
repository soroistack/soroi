import type { HistoryRow } from "~/features/translations/translation-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChangeCard } from "~/features/landing/components/ChangeCard";
import { demoProject, LOCALES } from "~/features/landing/demo-project";
import { KeyEditorField } from "~/features/translations/components/KeyEditorField";
import { SaveFooter } from "~/features/translations/components/SaveFooter";
import { StaleNotice } from "~/features/translations/components/StaleNotice";
import { useTRPC } from "~/platform/trpc-client";

const KEY = "safety.kids";
const SHOWN = 2;
const nothing = () => undefined;

function byChange(history: HistoryRow[]) {
  const numbers = [...new Set(history.map((row) => row.changeNumber))];
  return numbers.map((number) =>
    history.filter((row) => row.changeNumber === number),
  );
}

// The app's editor on one key. Its marks, its save form and its history all work.
export function BehindDemo() {
  const trpc = useTRPC();
  const { data: detail } = useSuspenseQuery(
    trpc.translations.key.queryOptions({ project: demoProject.slug, key: KEY }),
  );
  const [pending, setPending] = useState(
    new Map<string, { key: string; locale: string; value: string }>(),
  );
  const [message, setMessage] = useState("");

  function setText(locale: string, value: string | null) {
    const next = new Map(pending);
    if (value === null) next.delete(locale);
    else next.set(locale, { key: KEY, locale, value });
    setPending(next);
  }

  return (
    <div className="bg-raised/60 rounded-panel relative flex flex-col gap-6 overflow-hidden p-4 sm:p-6">
      <p className="font-mono text-sm">{KEY}</p>
      <div className="tr-editor flex flex-col gap-5">
        {LOCALES.map((locale) => {
          const since = detail?.stale[locale.code];
          return (
            <KeyEditorField
              key={locale.code}
              keyName={KEY}
              locale={locale}
              isSource={locale.code === demoProject.sourceLocale}
              value={detail?.cells[locale.code]?.value ?? null}
              mainValue={null}
              changed={false}
              branch={null}
              reverting={false}
              onRevert={nothing}
              pending={pending.get(locale.code)?.value ?? null}
              previousKey={undefined}
              nextKey={undefined}
              onChange={(value) => setText(locale.code, value)}
              notice={
                since ? (
                  <StaleNotice
                    slug={demoProject.slug}
                    keyName={KEY}
                    locale={locale.code}
                    since={since}
                  />
                ) : null
              }
            />
          );
        })}
      </div>
      <div className="flex min-h-40 flex-col gap-5">
        {byChange(detail?.history ?? [])
          .slice(0, SHOWN)
          .map((rows) => (
            <ChangeCard key={rows[0]?.changeNumber} rows={rows} />
          ))}
      </div>
      {pending.size > 0 ? (
        <div className="animate-pop-in shadow-menu absolute inset-x-0 bottom-0">
          <SaveFooter
            slug={demoProject.slug}
            branch={null}
            pending={pending}
            message={message}
            onMessageChange={setMessage}
            onDiscard={() => setPending(new Map())}
            onSaved={() => setPending(new Map())}
          />
        </div>
      ) : null}
    </div>
  );
}
