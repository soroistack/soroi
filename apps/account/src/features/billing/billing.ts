export function canSeeBilling(role: string | null) {
  return role === "owner" || role === "admin";
}

export const VAT_ID_STATUSES = [
  "pending",
  "verified",
  "unverified",
  "unavailable",
] as const;

export type VatIdStatus = (typeof VAT_ID_STATUSES)[number];

export type BillingCard = {
  status: "none" | "active" | "failed";
  brand: string | null;
  last4: string | null;
};

export type BillingCompany = {
  name: string | null;
  vatId: string | null;
  vatIdStatus: VatIdStatus | null;
};

export type BillingInvoice = {
  id: string;
  month: string | null;
  description: string | null;
  date: string;
  status: "draft" | "open" | "paid" | "failed" | "refunded";
  netCents: number;
  totalCents: number | null;
};

export type InvoiceDocument = {
  number: string;
  issuedAt: string;
  seller: { name: string | null; vatId: string | null };
  buyer: { name: string | null; address: string[]; vatId: string | null };
  lines: { app: string | null; description: string; netCents: number }[];
  netCents: number;
  taxes: { percent: number; cents: number }[];
  reverseCharge: boolean;
  totalCents: number;
  payUrl: string | null;
};

export type InvoiceView = InvoiceDocument & {
  month: string | null;
  paidAt: string | null;
  status: "open" | "paid" | "refunded" | "void";
};

export type CardFormSecrets = { clientSecret: string; publishableKey: string };
