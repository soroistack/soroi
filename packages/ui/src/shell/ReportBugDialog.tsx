import type { TelemetryAppId } from "@soroi/suite/telemetry";
import { useState } from "react";
import { sendBugReport } from "@soroi/suite/telemetry";

import { Button } from "../buttons/Button";
import { cn } from "../class-names";
import { inputClasses } from "../forms/input-classes";
import { TextField } from "../forms/TextField";
import { Modal } from "../overlays/Modal";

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
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">(
    "idle",
  );

  if (status === "sent") {
    return (
      <Modal title="Thank you" onClose={onClose}>
        <p className="text-fg-muted text-sm">
          We got your report and will look at it.
        </p>
        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Report a bug" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!message.trim()) return;
          setStatus("sending");
          const sent = await sendBugReport(app, domain, {
            message: message.trim(),
            email: email.trim() || undefined,
          });
          setStatus(sent ? "sent" : "failed");
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">What went wrong?</span>
          <textarea
            required
            autoFocus
            rows={6}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="What did you do, what did you expect, and what happened?"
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
            The report did not go through. Try again in a minute.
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
            Send report
          </Button>
        </div>
      </form>
    </Modal>
  );
}
