import type { FeedbackKind, TelemetryAppId } from "@soroi/suite/telemetry";
import { feedbackKinds, sendFeedback } from "@soroi/suite/telemetry";
import { useState } from "react";

import { Button } from "../buttons/Button";
import { cn } from "../class-names";
import { inputClasses } from "../forms/input-classes";
import { TextField } from "../forms/TextField";
import { Modal } from "../overlays/Modal";

const texts: Record<
  FeedbackKind,
  {
    name: string;
    title: string;
    question: string;
    placeholder: string;
    send: string;
    thanks: string;
  }
> = {
  bug: {
    name: "Bug",
    title: "Report a bug",
    question: "What went wrong?",
    placeholder: "What did you do, what did you expect, and what happened?",
    send: "Send report",
    thanks: "We got your report and will look at it.",
  },
  idea: {
    name: "Idea",
    title: "Suggest a change",
    question: "What should change?",
    placeholder: "What do you want to do, and what is in the way today?",
    send: "Send idea",
    thanks: "We got your idea and will look at it.",
  },
};

// The switch shows only where the app can send ideas too (see telemetry.ts). The text stays when the kind changes.
export function ReportBugDialog({
  app,
  domain,
  email: defaultEmail,
  onClose,
}: {
  app: TelemetryAppId;
  domain: string;
  email?: string;
  onClose: () => void;
}) {
  const kinds = feedbackKinds(app, domain);
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">(
    "idle",
  );
  const text = texts[kind];

  if (status === "sent") {
    return (
      <Modal title="Thank you" onClose={onClose}>
        <p className="text-fg-muted text-sm">{text.thanks}</p>
        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={text.title} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!message.trim()) return;
          setStatus("sending");
          const sent = await sendFeedback(app, domain, {
            kind,
            message: message.trim(),
            email: email.trim() || undefined,
          });
          setStatus(sent ? "sent" : "failed");
        }}
      >
        {kinds.length > 1 ? (
          <fieldset className="bg-raised/50 rounded-control flex self-start p-0.5">
            <legend className="sr-only">Kind</legend>
            {kinds.map((value) => (
              <label
                key={value}
                className="rounded-chip text-fg-muted hover:text-fg has-checked:bg-accent/15 has-checked:text-fg has-focus-visible:shadow-focus flex h-8 cursor-pointer items-center px-4 text-sm font-medium transition-colors duration-150"
              >
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="sr-only"
                />
                {texts[value].name}
              </label>
            ))}
          </fieldset>
        ) : null}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{text.question}</span>
          <textarea
            required
            autoFocus
            rows={6}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={text.placeholder}
            className={cn(inputClasses, "resize-y py-2 leading-6")}
          />
        </label>
        <TextField
          label="Email for a reply (optional)"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {status === "failed" ? (
          <p className="text-danger text-sm">
            It did not go through. Try again in a minute.
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={status === "sending"}
            disabled={!message.trim()}
          >
            {text.send}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
