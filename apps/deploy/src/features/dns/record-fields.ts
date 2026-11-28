import type { DnsRecordType } from "~/features/dns/dns";

export interface RecordField {
  key: string;
  label: string;
  placeholder: string;
  options?: readonly string[];
  multiline?: boolean;
}

// The input fields of one record value per type. buildRecordValue joins them in zonefile order.
export const RECORD_FIELDS: Record<DnsRecordType, readonly RecordField[]> = {
  A: [{ key: "address", label: "IPv4 address", placeholder: "192.0.2.10" }],
  AAAA: [{ key: "address", label: "IPv6 address", placeholder: "2001:db8::1" }],
  CNAME: [
    { key: "target", label: "Target host", placeholder: "app.example.net" },
  ],
  NS: [{ key: "target", label: "Nameserver", placeholder: "ns1.example.net" }],
  MX: [
    { key: "priority", label: "Priority", placeholder: "10" },
    { key: "host", label: "Mail server", placeholder: "mail.example.com" },
  ],
  TXT: [
    {
      key: "text",
      label: "Text",
      placeholder: "v=spf1 include:_spf.example.com -all",
      multiline: true,
    },
  ],
  SRV: [
    { key: "priority", label: "Priority", placeholder: "10" },
    { key: "weight", label: "Weight", placeholder: "5" },
    { key: "port", label: "Port", placeholder: "5060" },
    { key: "target", label: "Target host", placeholder: "sip.example.com" },
  ],
  CAA: [
    { key: "flags", label: "Flags", placeholder: "0" },
    {
      key: "tag",
      label: "Tag",
      placeholder: "issue",
      options: ["issue", "issuewild", "iodef"],
    },
    { key: "value", label: "Value", placeholder: "letsencrypt.org" },
  ],
};

export const RECORD_HINTS: Record<DnsRecordType, string> = {
  A: "Points the name to an IPv4 address.",
  AAAA: "Points the name to an IPv6 address.",
  CNAME:
    "Makes the name an alias of another host. It cannot share its name with other records.",
  MX: "Sends mail for the name to a mail server. Lower priority wins.",
  TXT: "Free text, e.g. SPF, DKIM or domain verification.",
  SRV: "Locates a service. Use a name like _sip._tcp.",
  CAA: "Says which certificate authorities may issue certificates for the name.",
  NS: "Delegates a subdomain to other nameservers.",
};

export function buildRecordValue(
  type: DnsRecordType,
  fields: Record<string, string>,
) {
  const get = (key: string) => (fields[key] ?? "").trim();
  if (type === "TXT") return fields.text ?? "";
  if (type === "CAA")
    return `${get("flags") || "0"} ${get("tag") || "issue"} "${get("value")}"`;
  return RECORD_FIELDS[type].map((field) => get(field.key)).join(" ");
}
