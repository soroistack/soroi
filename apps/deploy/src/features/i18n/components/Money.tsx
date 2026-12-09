import { useFormat } from "~/features/i18n/use-t";

// For money in JSX built outside a component, such as table cells.
export function Money({ cents }: { cents: number }) {
  return useFormat().money(cents);
}
