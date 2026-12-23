import type { RecoveryKit as Kit } from "~/features/keys/account-client";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { Download, Printer } from "lucide-react";
import { CopyButton } from "~/ui/CopyButton";
import { downloadText } from "~/ui/download-text";

function kitText(kit: Kit, email: string) {
  return [
    "Soroi Secrets recovery kit",
    "",
    `Account: ${email}`,
    `Secret key: ${kit.secretKeyText}`,
    `Recovery code: ${kit.recoveryCodeText}`,
    "",
    "Unlock on a new device: your master password and the secret key.",
    "Forgot the master password: the recovery code lets you set a new one.",
    "Soroi cannot open your vault without these. Keep this kit offline.",
    "",
  ].join("\n");
}

export function RecoveryKit({
  kit,
  email,
  onDone,
}: {
  kit: Kit;
  email: string;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Save your recovery kit
        </h2>
        <p className="text-fg-muted text-sm">
          Soroi never sees these two codes, so it cannot help you if you lose
          them. Print the kit or save the file somewhere offline.
        </p>
      </div>
      <dl className="bg-raised rounded-panel flex flex-col gap-4 p-4">
        {[
          ["Secret key", kit.secretKeyText],
          ["Recovery code", kit.recoveryCodeText],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1">
            <dt className="text-fg-muted text-caption">{label}</dt>
            <dd className="flex items-center gap-2 font-mono text-sm break-all">
              {value}
              <CopyButton value={value!} label={label!.toLowerCase()} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() =>
            downloadText("soroi-secrets-recovery-kit.txt", kitText(kit, email))
          }
        >
          <Download />
          Download kit
        </Button>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer />
          Print
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
          className="accent-accent"
        />
        I saved my recovery kit
      </label>
      <Button variant="primary" disabled={!saved} onClick={onDone}>
        Open my vault
      </Button>
    </div>
  );
}
