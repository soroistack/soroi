import { useContext, useMemo, useRef } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { demoProject } from "~/features/landing/demo-project";
import { siteDocument } from "~/features/landing/demo-site";
import { SectionLanguage } from "~/features/landing/section-language";
import { usePageEditor } from "~/features/landing/use-page-editor";
import { useTRPC } from "~/platform/trpc-client";

// The site of the boat rental in a frame of its own, with the app's in-page editor on it.
export function SiteDemo() {
  const { locale } = useContext(SectionLanguage);
  const frame = useRef<HTMLIFrameElement>(null);
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: sheet } = useSuspenseQuery(
    trpc.translations.sheet.queryOptions({ project: demoProject.slug }),
  );
  const save = useMutation(
    trpc.translations.save.mutationOptions({
      trpc: { context: { inPage: true } },
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.translations.pathKey(),
        }),
    }),
  );
  usePageEditor({
    frame,
    rows: sheet.rows,
    save: async (key, message, edits) => {
      const result = await save.mutateAsync({
        project: demoProject.slug,
        message,
        edits: edits.map(({ locale: code, value }) => ({
          type: "set",
          key,
          locale: code,
          value,
        })),
      });
      return result.changeSet?.number ?? null;
    },
  });

  // The editor puts a saved text into the page itself, so only another language makes a new page.
  const rows = useRef(sheet.rows);
  rows.current = sheet.rows;
  const site = useMemo(
    () =>
      siteDocument(
        locale,
        (key) =>
          rows.current.find((row) => row.key === key)?.cells[locale]?.value ??
          "",
      ),
    [locale],
  );

  return (
    <iframe
      ref={frame}
      srcDoc={site}
      loading="lazy"
      title="The site of a boat rental with the in-page editor on. Click a text to change it."
      className="rounded-panel bg-raised/60 block h-136 w-full"
    />
  );
}
