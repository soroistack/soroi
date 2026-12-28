import type { DnsRecord } from "~/features/domains/server/service";
import type { EventType } from "~/features/emails/email-status";
import type {
  EmailListItem,
  EventView,
} from "~/features/emails/server/service";
import { momentLabel } from "~/features/clock/format";

export interface DemoStep {
  title: "Accepted" | EventType;
  at: Date;
  recipient?: string;
  detail?: EventView["detail"];
}

export interface DemoMail extends Pick<
  EmailListItem,
  "id" | "to" | "subject" | "status" | "createdAt"
> {
  steps: DemoStep[];
}

const at = (time: string) => new Date(`2026-12-28T${time}+02:00`);

export const demoTime = (date: Date) => momentLabel(date, "Europe/Tallinn");

export const TAKEN = { message: "250 2.0.0 OK" };
export const UNKNOWN = {
  kind: "Permanent",
  message: "smtp; 550 5.1.1 user unknown",
};

function mail(
  to: string,
  subject: string,
  created: string,
  ...events: [DemoStep["title"], string, DemoStep["detail"]?][]
): DemoMail {
  const steps: DemoStep[] = [
    { title: "Accepted", at: at(created) },
    ...events.map(([title, time, detail]) => ({
      title,
      at: at(time),
      recipient: title === "sent" ? undefined : to,
      detail,
    })),
  ];
  const last = events.at(-1)?.[0];
  return {
    id: `${to}-${created}`,
    to: [to],
    subject,
    status: last && last !== "Accepted" ? last : "queued",
    createdAt: at(created),
    steps,
  };
}

export const grete = mail(
  "grete.saar@kodupost.ee",
  "Thank you for order 1204",
  "09:12:04",
  ["sent", "09:12:05"],
  ["delivered", "09:12:08", TAKEN],
);
export const bounced = mail(
  "info@vana-pood.ee",
  "Your order 1203 is on its way",
  "09:13:31",
  ["sent", "09:13:32"],
  ["bounced", "09:13:36", UNKNOWN],
);
export const suppressed = mail(
  "info@vana-pood.ee",
  "Invoice 2598 for 32.40 €",
  "09:14:20",
  ["suppressed", "09:14:20", { reason: "bounced" }],
);

export const earlier = [
  mail(
    "peeter@magi.ee",
    "Invoice 2596 for 47.80 €",
    "08:55:10",
    ["sent", "08:55:11"],
    ["delivered", "08:55:14", TAKEN],
  ),
  mail(
    "kati.kask@kodupost.ee",
    "Set a new password",
    "08:41:52",
    ["sent", "08:41:53"],
    ["delivered", "08:41:55", TAKEN],
  ),
  mail(
    "marco@caffe-nord.fi",
    "Your order 1201 is on its way",
    "08:20:07",
    ["sent", "08:20:08"],
    ["delivered", "08:20:12", TAKEN],
  ),
  mail(
    "helena@rannakohvik.ee",
    "Thank you for order 1200",
    "08:02:44",
    ["sent", "08:02:45"],
    ["delivered", "08:02:47", TAKEN],
  ),
  mail(
    "tauri@vesiratas.ee",
    "Thank you for order 1199",
    "07:36:19",
    ["sent", "07:36:20"],
    ["delivered", "07:36:23", TAKEN],
  ),
];

export const logMails = [
  bounced,
  grete,
  mail(
    "merle.rand@tartumaja.ee",
    "Set a new password",
    "09:06:48",
    ["sent", "09:06:49"],
    [
      "delivery_delayed",
      "09:21:50",
      { reason: "MailboxFull", message: "smtp; 452 4.2.2 mailbox full" },
    ],
  ),
  mail(
    "kadri.aas@kodupost.ee",
    "Your order 1187 is on its way",
    "08:31:15",
    ["sent", "08:31:16"],
    ["delivered", "08:31:19", TAKEN],
    ["complained", "08:47:02", { reason: "abuse" }],
  ),
];

export const demoRecords: Omit<DnsRecord, "state">[] = [
  {
    purpose: "Ownership",
    type: "TXT",
    name: "_soroi-send.kaskjatamm.ee",
    value: "soroi-send=5f0c1be27a9d4c36",
    required: true,
  },
  {
    purpose: "Signature (DKIM)",
    type: "CNAME",
    name: "q7vhk2m4xw9t._domainkey.kaskjatamm.ee",
    value: "q7vhk2m4xw9t.dkim.amazonses.com",
    required: true,
  },
];
