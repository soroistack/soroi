import type { BillingSummary } from "@soroi/suite/billing";
import { Badge } from "~/ui/Badge";
import { SettingRow } from "~/ui/SettingRow";

const VAT_ID_STATUS = {
  pending: { tone: "neutral", text: "Being checked" },
  verified: { tone: "add", text: "Verified" },
  unverified: { tone: "danger", text: "Not found in the EU register" },
  unavailable: { tone: "neutral", text: "EU register did not answer" },
} as const;

export function CompanyRows({
  company,
}: {
  company: BillingSummary["company"];
}) {
  const status = company.vatIdStatus && VAT_ID_STATUS[company.vatIdStatus];
  return (
    <>
      <SettingRow label="Company" value={company.name ?? "Not set"} />
      <SettingRow
        label="VAT ID"
        value={company.vatId ?? "Not set"}
        action={
          company.vatId && status ? (
            <Badge tone={status.tone}>{status.text}</Badge>
          ) : null
        }
      />
    </>
  );
}
