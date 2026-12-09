import type { TelemetryAppId } from "@soroi/suite/telemetry";
import { useState } from "react";
import { sendBugReport } from "@soroi/suite/telemetry";

import { Button } from "../buttons/Button";
import { cn } from "../class-names";
import { inputClasses } from "../forms/input-classes";
import { TextField } from "../forms/TextField";
import { Modal } from "../overlays/Modal";
import { useUiText } from "../text/ui-text";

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
  const text = useUiText();
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">(
    "idle",
  );

  if (status === "sent") {
    return (
      <Modal title={text.reportThanks} onClose={onClose}>
        <p className="text-fg-muted text-sm">
          {text.reportReceived}
        </p>
        <div className="flex justify-end">
          <Button variant="primary" onClick={onClose}>
            {text.close}
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={text.reportBug} onClose={onClose}>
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
          <span className="text-sm font-medium">{text.reportWhatWentWrong}</span>
          <textarea
            required
            autoFocus
            rows={6}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={text.reportPlaceholder}
            className={cn(inputClasses, "resize-y py-2 leading-6")}
          />
        </label>
        <TextField
          label={text.reportEmail}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {status === "failed" ? (
          <p className="text-danger text-sm">
            {text.reportFailed}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {text.cancel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={status === "sending"}
            disabled={!message.trim()}
          >
            {text.reportSend}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
