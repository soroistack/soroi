import { appUrl } from "@soroi/suite/urls";
import { sdkCode } from "~/features/keys/sdk-code";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { CodeField } from "~/ui/CodeField";

const mail = {
  from: "orders@your-domain.com",
  to: "you@example.com",
  subject: "Hello",
  text: "It works.",
};

export function SetupCode({ apiKey = "snd_your_key" }: { apiKey?: string }) {
  return (
    <>
      <CodeField label="Install the Soroi SDK" value="npm install @soroi/sdk" />
      <CodeField
        label="Set the key on your server"
        value={`SOROI_SEND_KEY=${apiKey}`}
      />
      <CodeField label="Send from your code" value={sdkCode(mail)} />
      <CodeField
        label="Or without the SDK"
        value={`curl ${appUrl("send", SOROI_DOMAIN, "/api/emails")} \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"from":"${mail.from}","to":"${mail.to}","subject":"${mail.subject}","text":"${mail.text}"}'`}
      />
    </>
  );
}
