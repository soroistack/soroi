import { useState } from "react";
import { domainNameSchema } from "~/features/apps/apps";
import { DnsInstructions } from "~/features/apps/components/DnsInstructions";
import { DEMO_DOMAIN } from "~/features/landing/demo-deploys";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// A documentation address (RFC 5737).
const SERVER_IP = "203.0.113.24";

// The visitor's own domain with the record the app would ask for.
export function DomainDemo() {
  const [domain, setDomain] = useState(DEMO_DOMAIN);
  const [shown, setShown] = useState(DEMO_DOMAIN);
  const error = domainNameSchema.safeParse(domain).error?.issues[0]?.message;
  return (
    <div className="deploy-domain bg-raised/60 rounded-panel flex flex-col gap-5 p-4 sm:p-6">
      <Field label="Domain" error={error}>
        <Input
          mono
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={domain}
          onChange={(event) => {
            const typed = event.currentTarget.value;
            setDomain(typed);
            const parsed = domainNameSchema.safeParse(typed);
            if (parsed.success) setShown(parsed.data);
          }}
        />
      </Field>
      <DnsInstructions domain={shown} ipv4={SERVER_IP} />
    </div>
  );
}
