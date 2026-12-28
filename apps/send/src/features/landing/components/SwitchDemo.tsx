import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { cn } from "@soroi/ui";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { CodeField } from "~/ui/CodeField";

const api = appUrl("send", SOROI_DOMAIN, "/api");

const ways = [
  {
    name: "Resend SDK",
    fields: [
      {
        label: "Change these two lines",
        value: `RESEND_BASE_URL=${api}
RESEND_API_KEY=snd_your_key`,
      },
      {
        label: "Your code stays as it is",
        value: `const resend = new Resend(process.env.RESEND_API_KEY);

await resend.emails.send({
  from: "Kask & Tamm Coffee <tellimused@kaskjatamm.ee>",
  to: "grete.saar@kodupost.ee",
  subject: "Thank you for order 1204",
  html,
});`,
      },
    ],
  },
  {
    name: "Any other app",
    fields: [
      {
        label: "One HTTP request",
        value: `curl ${api}/emails \\
  -H "Authorization: Bearer snd_your_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "from": "tellimused@kaskjatamm.ee",
    "to": "grete.saar@kodupost.ee",
    "subject": "Thank you for order 1204",
    "text": "We got your order."
  }'`,
      },
    ],
  },
  {
    name: "Webhook",
    fields: [
      {
        label: "What your app gets when an e-mail bounces",
        value: `{
  "type": "email.bounced",
  "created_at": "2026-12-28T07:13:36.000Z",
  "data": {
    "to": ["info@vana-pood.ee"],
    "subject": "Your order 1203 is on its way",
    "bounce": {
      "type": "Permanent",
      "message": "smtp; 550 5.1.1 user unknown"
    }
  }
}`,
      },
    ],
  },
];

export function SwitchDemo() {
  const [way, setWay] = useState(ways[0]!);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-1">
        {ways.map((item) => (
          <button
            key={item.name}
            type="button"
            aria-pressed={item === way}
            onClick={() => setWay(item)}
            className={cn(
              "rounded-control h-11 cursor-pointer px-3 text-sm font-medium transition-colors duration-150",
              item === way
                ? "bg-accent/12 text-accent"
                : "text-fg-muted hover:bg-raised/60 hover:text-fg",
            )}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div
        key={way.name}
        className="send-step flex min-h-100 flex-col gap-6 sm:min-h-96"
      >
        {way.fields.map((field) => (
          <CodeField key={field.label} {...field} />
        ))}
      </div>
    </div>
  );
}
