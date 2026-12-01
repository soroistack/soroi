import type { ErrorComponentProps } from "@tanstack/react-router";
import { ErrorPage as SoroiErrorPage } from "@soroi/ui";

export function ErrorPage(props: ErrorComponentProps) {
  return (
    <SoroiErrorPage
      {...props}
      appName="Soroi Deploy"
      homeLabel="Back to mission control"
    />
  );
}
