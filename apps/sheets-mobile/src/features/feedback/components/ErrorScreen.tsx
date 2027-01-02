import type { ErrorBoundaryProps } from "expo-router";
import { useEffect } from "react";
import { reportError } from "@soroi/phone-report";
import { ErrorBoundary } from "expo-router";

export function ErrorScreen(props: ErrorBoundaryProps) {
  useEffect(() => reportError(props.error), [props.error]);
  return <ErrorBoundary {...props} />;
}
