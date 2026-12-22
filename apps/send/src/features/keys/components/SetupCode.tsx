import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { CodeField } from "~/ui/CodeField";

export function SetupCode({
  apiKey = "snd_your_key",
  from = "orders@your-domain.com",
}: {
  apiKey?: string;
  from?: string;
}) {
  const api = appUrl("send", SOROI_DOMAIN, "/api");
  return (
    <>
      <CodeField
        label="An app that uses the Resend SDK"
        value={`RESEND_BASE_URL=${api}\nRESEND_API_KEY=${apiKey}`}
      />
      <CodeField
        label="Any other app"
        value={`curl ${api}/emails \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"from":"${from}","to":"you@example.com","subject":"Hello","text":"It works."}'`}
      />
    </>
  );
}
