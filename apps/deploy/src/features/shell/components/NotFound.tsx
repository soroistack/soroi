import { NotFoundPage } from "@soroi/ui";
import { useT } from "~/features/i18n/use-t";

export function NotFound({ data }: { data?: unknown }) {
  const t = useT();
  return (
    <NotFoundPage
      data={data}
      description={t("shell.notFound.nothingAnswersAtThis")}
      homeLabel={t("shell.notFound.backToMissionControl")}
    />
  );
}
