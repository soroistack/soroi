import type { BillingCompany } from "~/features/billing/billing";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  COMPANY_NAME_MAX,
  VAT_ID_MAX,
} from "~/features/billing/company-details";
import { saveCompany } from "~/features/billing/functions";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

const VAT_ID_STATUS = {
  pending: { tone: "neutral", text: "VAT ID is being checked" },
  verified: { tone: "add", text: "VAT ID verified" },
  unverified: { tone: "danger", text: "VAT ID not in the EU register" },
  unavailable: { tone: "neutral", text: "EU register did not answer" },
} as const;

export function CompanyRow({ company }: { company: BillingCompany }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const status = company.vatIdStatus && VAT_ID_STATUS[company.vatIdStatus];
  const details = [
    company.name,
    company.vatId ? `VAT ID ${company.vatId}` : null,
  ].filter(Boolean);

  const close = () => {
    setError(null);
    setEditing(false);
  };

  return (
    <SettingRow
      label="Company"
      value={
        details.length > 0
          ? details.join(", ")
          : "Add a company name and VAT ID for your invoices."
      }
      action={
        <>
          {company.vatId && status ? (
            <Badge tone={status.tone}>{status.text}</Badge>
          ) : null}
          {editing ? null : (
            <Button size="sm" onClick={() => setEditing(true)}>
              {details.length > 0 ? "Edit" : "Add company"}
            </Button>
          )}
        </>
      }
    >
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setPending(true);
            const result = await saveCompany({
              data: {
                companyName: String(form.get("companyName")),
                vatId: String(form.get("vatId")),
              },
            }).catch(() => ({
              ok: false as const,
              message: "The company was not saved. Try again.",
            }));
            setPending(false);
            if (!result.ok) return setError(result.message);
            close();
            toast.success("Company saved");
            await router.invalidate();
          }}
        >
          <TextField
            label="Company name"
            name="companyName"
            defaultValue={company.name ?? ""}
            autoComplete="organization"
            maxLength={COMPANY_NAME_MAX}
            autoFocus
            className="max-w-sm"
          />
          <TextField
            label="VAT ID"
            name="vatId"
            defaultValue={company.vatId ?? ""}
            placeholder="EE123456789"
            autoComplete="off"
            maxLength={VAT_ID_MAX}
            className="max-w-sm"
          />
          <p className="text-fg-muted text-sm">
            New invoices use these. Invoices you already have do not change.
          </p>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={pending}>
              Save company
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={close}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
