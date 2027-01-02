import { z } from "zod/v4";

const EU_VAT_PREFIXES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "EL",
  "ES",
  "FI",
  "FR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
  "XI",
];

const EU_VAT_ID = new RegExp(`^(${EU_VAT_PREFIXES.join("|")})[A-Z0-9]{2,13}$`);

function normalizeVatId(value: string) {
  const compact = value.toUpperCase().replace(/[\s.-]/g, "");
  return compact.startsWith("GR") ? `EL${compact.slice(2)}` : compact;
}

export const COMPANY_NAME_MAX = 200;
export const VAT_ID_MAX = 40;

export const companyDetails = z.object({
  companyName: z
    .string()
    .trim()
    .max(COMPANY_NAME_MAX, `Use at most ${COMPANY_NAME_MAX} characters.`)
    .transform((value) => value || null),
  vatId: z
    .string()
    .max(VAT_ID_MAX, "Enter a VAT ID like EE123456789.")
    .transform(normalizeVatId)
    .refine(
      (value) => value === "" || EU_VAT_ID.test(value),
      "Enter an EU VAT ID with its country prefix, like EE123456789.",
    )
    .transform((value) => value || null),
});

export type CompanyDetails = z.output<typeof companyDetails>;
