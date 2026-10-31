import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import {
  COMPANY_NAME_MAX,
  setBusinessDetailsInput,
} from "~/features/billing/billing";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function BusinessDetailsDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const save = useMutation(trpc.billing.setBusinessDetails.mutationOptions());
  const saved = data.businessDetails;
  const [companyName, setCompanyName] = useState(saved.companyName ?? "");
  const [vatId, setVatId] = useState(saved.vatId ?? "");
  const [errors, setErrors] = useState<{
    companyName?: string;
    vatId?: string;
  }>({});

  async function submit() {
    const parsed = setBusinessDetailsInput.safeParse({ companyName, vatId });
    if (!parsed.success) {
      const issues = parsed.error.issues;
      setErrors({
        companyName: issues.find((issue) => issue.path[0] === "companyName")
          ?.message,
        vatId: issues.find((issue) => issue.path[0] === "vatId")?.message,
      });
      throw new Error("Invalid business details.");
    }
    try {
      await save.mutateAsync({ companyName, vatId });
    } catch (mutationError) {
      const message =
        mutationError instanceof Error ? mutationError.message : "Try again.";
      setErrors({ vatId: message });
      throw mutationError;
    }
    await queryClient.invalidateQueries({
      queryKey: trpc.billing.overview.queryKey(),
    });
    toast.success("Business details saved.");
  }

  return (
    <ConfirmDialog
      trigger={<Button size="sm">Edit</Button>}
      title="Business details"
      description="Invoices show these. Leave a field empty to remove it."
      confirmLabel="Save details"
      onOpenChange={(open) => {
        if (open) {
          setCompanyName(saved.companyName ?? "");
          setVatId(saved.vatId ?? "");
          setErrors({});
        }
      }}
      onConfirm={submit}
    >
      <div className="flex flex-col gap-4">
        <Field label="Company name" error={errors.companyName}>
          <Input
            value={companyName}
            maxLength={COMPANY_NAME_MAX}
            autoComplete="organization"
            onChange={(event) => {
              setCompanyName(event.currentTarget.value);
              setErrors((current) => ({ ...current, companyName: undefined }));
            }}
          />
        </Field>
        <Field
          label="EU VAT ID"
          hint="With the country prefix, e.g. DE123456789. An Estonian (EE) VAT ID gets Estonian VAT as usual, without reverse charge."
          error={errors.vatId}
        >
          <Input
            mono
            value={vatId}
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => {
              setVatId(event.currentTarget.value);
              setErrors((current) => ({ ...current, vatId: undefined }));
            }}
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}
