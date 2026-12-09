import { useFormat, useT } from "~/features/i18n/use-t";

export function UsedBy({ names }: { names: string[] }) {
  const t = useT();
  const format = useFormat();
  return t("appDatabases.sharedPostgresList.usedBy", {
    usedByText: format.list(names),
  });
}
