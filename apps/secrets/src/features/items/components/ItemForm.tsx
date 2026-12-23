import type { ItemData, ItemKind } from "@soroi/secrets-crypto";
import { useId, useState } from "react";
import {
  newOtpField,
  normalizeOtp,
  otpField,
  passkeysOf,
} from "@soroi/secrets-crypto";
import { Button, cn, inputClasses, Modal, TextField } from "@soroi/ui";
import { Dices } from "lucide-react";
import { generatePassword } from "~/features/items/generate-password";
import {
  ITEM_KIND_LIST,
  ITEM_KINDS,
  primaryValue,
} from "~/features/items/item-kinds";
import { OtpField } from "~/features/otp/components/OtpField";

export function ItemForm({
  initial,
  onSave,
  onClose,
}: {
  initial: ItemData | null;
  onSave: (data: ItemData) => Promise<void>;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<ItemKind>(initial?.kind ?? "login");
  const [secret, setSecret] = useState(initial ? primaryValue(initial) : "");
  const initialOtp = (initial && otpField(initial)?.value) ?? "";
  const [otp, setOtp] = useState(initialOtp);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const config = ITEM_KINDS[kind];
  const secretId = useId();
  // A login made with a passkey may have no password.
  const secretRequired = !(initial && passkeysOf(initial).length > 0);

  async function submit(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const url = text("url");
    const withOtp = kind === "login";
    // Keeps fields and keys this form does not show, so nothing another client added is lost.
    const otherFields = (initial?.fields ?? []).filter(
      (field) =>
        field.id !== config.field.id && !(withOtp && field.type === "totp"),
    );
    const oldOtp = initial ? otpField(initial) : undefined;
    if (withOtp && oldOtp && otp === initialOtp) {
      otherFields.push(oldOtp);
    } else if (withOtp && otp.trim()) {
      const link = normalizeOtp(otp, {
        issuer: text("name"),
        account: text("username"),
      });
      if (!link) {
        setError("The 2FA code is not a valid setup key.");
        return;
      }
      otherFields.push({ ...(oldOtp ?? newOtpField("")), value: link });
    }
    const data: ItemData = {
      ...initial,
      kind,
      name: text("name"),
      urls: config.url && url ? [url, ...(initial?.urls.slice(1) ?? [])] : [],
      username: config.username ? text("username") : "",
      fields: [{ ...config.field, value: secret }, ...otherFields],
      notes: text("notes"),
      tags: initial?.tags ?? [],
    };
    setSaving(true);
    setError(null);
    try {
      await onSave(data);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saving failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={initial ? `Edit ${initial.name}` : "Add item"}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(new FormData(event.currentTarget));
        }}
      >
        <div className="flex flex-wrap gap-1">
          {ITEM_KIND_LIST.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              className={cn(
                "rounded-control text-fg-muted hover:text-fg cursor-pointer px-3 py-1.5 text-sm transition-colors",
                value === kind && "bg-raised text-fg",
              )}
            >
              {ITEM_KINDS[value].label}
            </button>
          ))}
        </div>
        <TextField
          label="Name"
          name="name"
          required
          maxLength={120}
          defaultValue={initial?.name}
          autoFocus
        />
        {config.url ? (
          <TextField
            label="Website"
            name="url"
            type="url"
            placeholder="https://"
            defaultValue={initial?.urls[0]}
          />
        ) : null}
        {config.username ? (
          <TextField
            label="Username"
            name="username"
            autoComplete="off"
            defaultValue={initial?.username}
          />
        ) : null}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor={secretId}>{config.field.label}</label>
            {kind === "login" || kind === "api_key" ? (
              <button
                type="button"
                onClick={() => setSecret(generatePassword())}
                className="text-fg-muted hover:text-fg flex cursor-pointer items-center gap-1 text-sm font-normal"
              >
                <Dices className="size-3.5" />
                Generate
              </button>
            ) : null}
          </div>
          {config.field.multiline ? (
            <textarea
              id={secretId}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              required={secretRequired}
              rows={6}
              spellCheck={false}
              className={cn(inputClasses, "min-h-32 py-2 font-mono")}
            />
          ) : (
            <input
              id={secretId}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              required={secretRequired}
              autoComplete="off"
              spellCheck={false}
              className={cn(inputClasses, "h-10 font-mono")}
            />
          )}
        </div>
        {kind === "login" ? <OtpField value={otp} onChange={setOtp} /> : null}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Notes</span>
          <textarea
            name="notes"
            rows={3}
            defaultValue={initial?.notes}
            className={cn(inputClasses, "py-2")}
          />
        </label>
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
