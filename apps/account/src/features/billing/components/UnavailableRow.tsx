import { useRouter } from "@tanstack/react-router";
import { Button } from "~/ui/Button";
import { SettingRow } from "~/ui/SettingRow";

export function UnavailableRow() {
  const router = useRouter();
  return (
    <SettingRow
      label="Soroi Deploy did not answer"
      value="Its costs, the card, company details and invoices are missing here until it does."
      action={
        <Button size="sm" onClick={() => router.invalidate()}>
          Try again
        </Button>
      }
    />
  );
}
