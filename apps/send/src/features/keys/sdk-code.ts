import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The SDK sends to send.soroi.dev by itself. Another Soroi needs its address.
const url =
  SOROI_DOMAIN === "soroi.dev"
    ? ""
    : `\n  url: "${appUrl("send", SOROI_DOMAIN, "")}",`;

export function sdkCode(mail: {
  from: string;
  to: string;
  subject: string;
  text: string;
}) {
  return `import { createEmail } from "@soroi/sdk/email";

const email = createEmail({
  key: process.env.SOROI_SEND_KEY,
  from: "${mail.from}",${url}
});

await email.send({
  to: "${mail.to}",
  subject: "${mail.subject}",
  text: "${mail.text}",
});`;
}
