import type { ErrorComponentProps } from "@tanstack/react-router";
import { ErrorPage as SoroiErrorPage } from "@soroi/ui";
import { useT } from "~/features/i18n/use-t";

export function ErrorPage(props: ErrorComponentProps) {
  const t = useT();
  return (
    <SoroiErrorPage
      {...props}
      appName="Soroi Deploy"
      homeLabel={t("shell.errorPage.backToMissionControl")}
    />
  );
}
