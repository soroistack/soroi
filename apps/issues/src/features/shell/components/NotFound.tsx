import { ErrorPage } from "~/features/shell/components/ErrorPage";

export function NotFound() {
  return <ErrorPage status={404} message="Page not found" />;
}
