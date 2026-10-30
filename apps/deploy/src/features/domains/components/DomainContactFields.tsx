import type {
  ContactFormValues,
  ContactProblems,
} from "~/features/domains/domains";
import { countryOptions } from "~/features/domains/countries";
import { contactFieldsNeeded, GDPR_NOTICE } from "~/features/domains/domains";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

interface DomainContactFieldsProps {
  values: ContactFormValues;
  onChange: (values: ContactFormValues) => void;
  problems: ContactProblems;
  // The TLDs this contact is for. They decide which extra fields show.
  tlds: readonly string[];
}

// The domain owner's details. The domain is registered in this name.
export function DomainContactFields({
  values,
  onChange,
  problems,
  tlds,
}: DomainContactFieldsProps) {
  const needed = contactFieldsNeeded(tlds);
  const organisation = values.kind === "organisation";
  const set = (patch: Partial<ContactFormValues>) =>
    onChange({ ...values, ...patch });
  const text = (key: keyof ContactFormValues) => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) =>
      set({ [key]: event.target.value }),
    "aria-invalid": problems[key as keyof ContactProblems] ? true : undefined,
  });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-fg-muted text-[0.8125rem]">{GDPR_NOTICE}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Owner">
          <Select
            value={values.kind}
            onValueChange={(kind) => set({ kind })}
            items={[
              { value: "person", label: "A person" },
              { value: "organisation", label: "A company or organisation" },
            ]}
          />
        </Field>
        <Field label="Full name" error={problems.name}>
          <Input autoComplete="name" {...text("name")} />
        </Field>
        {organisation ? (
          <Field
            label="Organisation"
            error={problems.organisation}
            className="sm:col-span-2"
          >
            <Input autoComplete="organization" {...text("organisation")} />
          </Field>
        ) : null}
        <Field
          label="Email"
          hint="The registry may email this address to confirm it."
          error={problems.email}
        >
          <Input type="email" autoComplete="email" {...text("email")} />
        </Field>
        <Field label="Phone" hint="e.g. +372 5551234" error={problems.phone}>
          <Input type="tel" autoComplete="tel" {...text("phone")} />
        </Field>
        <Field
          label="Street address"
          error={problems.street}
          className="sm:col-span-2"
        >
          <Input autoComplete="street-address" {...text("street")} />
        </Field>
        <Field label="City" error={problems.city}>
          <Input autoComplete="address-level2" {...text("city")} />
        </Field>
        <Field label="Postal code" error={problems.postalCode}>
          <Input autoComplete="postal-code" {...text("postalCode")} />
        </Field>
        <Field
          label="Country"
          hint={
            needed.euCountry
              ? ".eu needs an owner in the EU or EEA."
              : undefined
          }
          error={problems.country}
        >
          <Select
            value={values.country || null}
            placeholder="Pick a country"
            onValueChange={(country) => set({ country })}
            items={countryOptions()}
          />
        </Field>
        <Field label="State or region" hint="Optional">
          <Input autoComplete="address-level1" {...text("state")} />
        </Field>
        {needed.registryCode || organisation ? (
          <Field
            label={organisation ? "Registry code" : "Personal ID code"}
            hint={
              organisation
                ? "The company's registry or business ID. .ee and .fi need it."
                : "Your national ID code. .ee needs it; .fi needs it from Finnish owners."
            }
            error={problems.registryCode}
          >
            <Input mono {...text("registryCode")} />
          </Field>
        ) : null}
        {organisation ? (
          <Field label="VAT number" hint="Optional">
            <Input mono {...text("vatNumber")} />
          </Field>
        ) : null}
      </div>
    </div>
  );
}
