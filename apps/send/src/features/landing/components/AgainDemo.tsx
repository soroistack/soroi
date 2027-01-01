import type { DemoMail, DemoStep } from "~/features/landing/demo-mails";
import { useState } from "react";
import { Button, cn } from "@soroi/ui";
import { EmailSummary } from "~/features/emails/components/EmailSummary";
import { EventItem } from "~/features/emails/components/EventItem";
import {
  bounced,
  demoTime,
  earlier,
  grete,
  TAKEN,
  UNKNOWN,
} from "~/features/landing/demo-mails";

const people: {
  address: string;
  about: string;
  answers: Pick<DemoStep, "title" | "detail">[];
}[] = [
  {
    address: bounced.to[0]!,
    about: "This address no longer exists",
    answers: [{ title: "bounced", detail: UNKNOWN }],
  },
  {
    address: "kadri.aas@kodupost.ee",
    about: "Marks your e-mail as spam",
    answers: [
      { title: "delivered", detail: TAKEN },
      { title: "complained", detail: { reason: "abuse" } },
    ],
  },
  {
    address: grete.to[0]!,
    about: "Reads it",
    answers: [{ title: "delivered", detail: TAKEN }],
  },
];

const EARLIER = [grete, ...earlier.slice(0, 2)];
const FIRST_ORDER = 1205;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// The reader sends e-mails to three made-up people. The second e-mail to an address that
// bounced or complained stays home, like in the app. Nothing leaves the browser.
export function AgainDemo() {
  const [address, setAddress] = useState(people[0]!.address);
  const [mails, setMails] = useState<DemoMail[]>(EARLIER);
  const [blocked, setBlocked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const newest = mails[0]!;
  const latest = newest.steps.at(-1)!;

  async function send() {
    const person = people.find((item) => item.address === address)!;
    const id = crypto.randomUUID();
    const order = FIRST_ORDER + mails.length - EARLIER.length;
    const step = (next: Pick<DemoStep, "title" | "detail">) =>
      setMails((old) =>
        old.map((mail) =>
          mail.id === id && next.title !== "Accepted"
            ? {
                ...mail,
                status: next.title,
                steps: [
                  ...mail.steps,
                  {
                    ...next,
                    at: new Date(),
                    recipient: next.title === "sent" ? undefined : address,
                  },
                ],
              }
            : mail,
        ),
      );
    const createdAt = new Date();
    setBusy(true);
    setMails((old) => [
      {
        id,
        to: [address],
        subject: `Thank you for order ${order}`,
        status: "queued",
        createdAt,
        steps: [{ title: "Accepted", at: createdAt }],
      },
      ...old,
    ]);
    await wait(600);
    const reason = blocked[address];
    if (reason) step({ title: "suppressed", detail: { reason } });
    else {
      step({ title: "sent" });
      for (const answer of person.answers) {
        await wait(1000);
        step(answer);
        if (answer.title === "bounced" || answer.title === "complained")
          setBlocked((old) => ({ ...old, [address]: answer.title }));
      }
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-1">
        <legend className="pb-2 text-sm font-medium">Send an e-mail to</legend>
        {people.map((person) => (
          <label
            key={person.address}
            className={cn(
              "rounded-control flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors duration-150",
              address === person.address
                ? "bg-accent/12"
                : "hover:bg-raised/60",
            )}
          >
            <input
              type="radio"
              name="send-demo-to"
              checked={address === person.address}
              onChange={() => setAddress(person.address)}
              className="accent-accent size-4 shrink-0"
            />
            <span className="min-w-0 flex-1 sm:flex sm:gap-4">
              <span className="block truncate text-sm font-medium sm:flex-1">
                {person.address}
              </span>
              <span className="text-fg-muted block text-sm">
                {person.about}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <Button
        variant="primary"
        loading={busy}
        onClick={() => void send()}
        className="self-start"
      >
        {address in blocked ? "Send again" : "Send"}
      </Button>
      <div className="bg-raised/60 rounded-panel flex flex-col overflow-hidden">
        <ul className="flex flex-col px-2 py-3">
          {mails.slice(0, EARLIER.length).map((mail) => (
            <li key={mail.id} className="send-step px-3 py-2.5">
              <EmailSummary item={mail} time={demoTime(mail.createdAt)} />
            </li>
          ))}
        </ul>
        <ol
          aria-live="polite"
          className="bg-raised min-h-38 px-5 py-4 sm:min-h-28"
        >
          <EventItem {...latest} time={demoTime(latest.at)} />
        </ol>
      </div>
    </div>
  );
}
