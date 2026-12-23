import type {
  ExportPart,
  ImportedCode,
  ImportResult,
  ItemData,
} from "@soroi/secrets-crypto";
import type { DecryptedItem } from "~/features/items/items-client";
import { useMemo, useRef, useState } from "react";
import {
  importCodes,
  itemFromCode,
  itemWithCode,
  matchItem,
  missingParts,
  otpField,
  otpKey,
  parseMigrationLink,
  PasswordNeeded,
  withCode,
} from "@soroi/secrets-crypto";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { OtpCode } from "~/features/otp/components/OtpCode";
import { QrButtons } from "~/features/otp/components/QrButtons";
import { QrScanner } from "~/features/otp/components/QrScanner";
import { decodeQrImage, imageFromClipboard } from "~/features/otp/qr-decode";

type Target = "new" | "skip" | string;

export function ImportCodes({
  items,
  save,
  onClose,
}: {
  items: DecryptedItem[];
  save: (input: {
    id?: string;
    version: number;
    before: ItemData | null;
    data: ItemData;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [list, setList] = useState<{
    codes: ImportedCode[];
    targets: Target[];
  }>({
    codes: [],
    targets: [],
  });
  const { codes, targets } = list;
  const [skipped, setSkipped] = useState(0);
  const [parts, setParts] = useState<ExportPart[]>([]);
  const [scanning, setScanning] = useState(false);
  const [locked, setLocked] = useState<{
    name: string;
    bytes: Uint8Array;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const logins = useMemo(
    () =>
      items.flatMap((item) =>
        item.data && item.data.kind === "login" && item.row.deletedAt === null
          ? [{ id: item.row.id, version: item.row.version, data: item.data }]
          : [],
      ),
    [items],
  );

  // Adds codes the list does not have yet. Each item gets at most one code by default, and a
  // code the vault already holds is not imported again.
  // Functional updates: several QR images arrive one after another from the same render.
  function add(found: ImportResult) {
    setSkipped((count) => count + found.skipped);
    const { part } = found;
    if (part) setParts((current) => [...current, part]);
    setError(null);
    setList((current) => {
      const known = new Set(current.codes.map((code) => otpKey(code.otp)));
      const fresh = found.codes.filter((code) => {
        const key = otpKey(code.otp);
        if (known.has(key)) return false;
        known.add(key);
        return true;
      });
      const used = new Set(current.targets);
      const nextTargets = fresh.map((code) => {
        if (itemWithCode(code, logins)) return "skip";
        const free = logins.filter((login) => !used.has(login.id));
        const match = matchItem(code, free);
        if (match) used.add(match);
        return match ?? "new";
      });
      return {
        codes: [...current.codes, ...fresh],
        targets: [...current.targets, ...nextTargets],
      };
    });
  }

  function fromQr(text: string) {
    try {
      if (/^otpauth-migration:/i.test(text)) add(parseMigrationLink(text));
      else if (/^otpauth:/i.test(text)) {
        void importCodes(text)
          .then(add)
          .catch((cause: Error) => setError(cause.message));
      } else {
        setError("This QR code is not a 2FA code.");
      }
    } catch (cause) {
      setError((cause as Error).message);
    }
    return false;
  }

  async function fromFile(
    input: { name: string; bytes: Uint8Array },
    secret?: string,
  ) {
    try {
      add(await importCodes(input, secret));
      setLocked(null);
      setPassword("");
    } catch (cause) {
      if (cause instanceof PasswordNeeded) {
        setLocked(input);
        setError(null);
      } else {
        setError((cause as Error).message);
      }
    }
  }

  function pick(index: number, target: Target) {
    setList({
      codes,
      targets: targets.map((current, i) => {
        if (i === index) return target;
        // An item takes one code. The row that had it gets a new item instead.
        return target !== "new" && target !== "skip" && current === target
          ? "new"
          : current;
      }),
    });
  }

  async function run() {
    setSaving(true);
    let done = 0;
    let at = 0;
    try {
      for (const [index, code] of codes.entries()) {
        at = index;
        const target = targets[index];
        if (!target || target === "skip") continue;
        const login = logins.find((entry) => entry.id === target);
        if (login) {
          await save({
            id: login.id,
            version: login.version,
            before: login.data,
            data: withCode(login.data, code.otp),
          });
        } else {
          await save({ version: 0, before: null, data: itemFromCode(code) });
        }
        done++;
      }
      toast.success(`Imported ${done} 2FA ${done === 1 ? "code" : "codes"}`);
      onClose();
    } catch (cause) {
      setList({ codes: codes.slice(at), targets: targets.slice(at) });
      setError(
        `${(cause as Error).message} ${done} of the codes were saved before this. The rest are still in the list.`,
      );
    } finally {
      setSaving(false);
    }
  }

  const count = targets.filter((target) => target !== "skip").length;
  const missing = missingParts(parts);

  return (
    <Modal title="Import 2FA codes" onClose={onClose} wide>
      <div
        className="flex flex-col gap-4"
        onPaste={(event) => {
          const image = imageFromClipboard(event);
          if (image) {
            event.preventDefault();
            void decodeQrImage(image).then((text) =>
              text ? fromQr(text) : setError("No QR code in the pasted image."),
            );
            return;
          }
          const text = event.clipboardData.getData("text");
          if (/otpauth/i.test(text)) {
            event.preventDefault();
            void importCodes(text)
              .then(add)
              .catch((cause: Error) => setError(cause.message));
          }
        }}
      >
        <div className="text-fg-muted flex flex-col gap-2 text-sm">
          <p>
            <span className="text-fg font-medium">Google Authenticator:</span>{" "}
            on the phone, open Transfer accounts, then Export accounts. Scan
            each QR code it shows, or save screenshots and choose them as QR
            images.
          </p>
          <p>
            <span className="text-fg font-medium">Other apps:</span> choose the
            export file. 1Password (.1pux or .csv), Bitwarden (.json or .csv,
            not encrypted), Aegis (.json, encrypted or not).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <QrButtons
            onCamera={() => setScanning(true)}
            onImageText={fromQr}
            onError={setError}
          />
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="text-fg-muted hover:text-fg flex cursor-pointer items-center gap-1 text-sm"
          >
            <FileUp className="size-3.5" />
            Export file
          </button>
          <input
            ref={file}
            type="file"
            accept=".1pux,.csv,.json,.txt"
            hidden
            onChange={async (event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (!chosen) return;
              await fromFile({
                name: chosen.name,
                bytes: new Uint8Array(await chosen.arrayBuffer()),
              });
            }}
          />
        </div>
        {scanning ? (
          <QrScanner
            hint={
              codes.length > 0
                ? `${codes.length} codes read. Show the next QR code, or stop the camera.`
                : "Show the export QR code to the camera."
            }
            onCode={fromQr}
            onClose={() => setScanning(false)}
          />
        ) : null}
        {locked ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void fromFile(locked, password);
            }}
          >
            <label className="flex flex-1 flex-col gap-1.5">
              <span className="text-sm font-medium">
                Password of {locked.name}
              </span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoFocus
                className={cn(inputClasses, "h-10")}
              />
            </label>
            <Button type="submit" variant="secondary">
              Open
            </Button>
          </form>
        ) : null}
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        {missing ? (
          <p className="text-sm">
            {missing.read} of {missing.total} QR codes read. Read the others
            too, their codes are not in the list yet.
          </p>
        ) : null}
        {codes.length > 0 ? (
          <ul className="bg-canvas rounded-control flex flex-col px-3 py-1">
            {codes.map((code, index) => {
              const held = itemWithCode(code, logins);
              return (
                <li
                  key={code.otp}
                  className="flex flex-wrap items-center gap-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">
                      {code.issuer || code.name || "No issuer"}
                    </span>
                    <span className="text-fg-muted text-caption truncate">
                      {[code.account, held && `already in ${held.data.name}`]
                        .filter(Boolean)
                        .join(" · ") || " "}
                    </span>
                  </div>
                  <OtpCode value={code.otp} />
                  <select
                    value={targets[index]}
                    onChange={(event) => pick(index, event.target.value)}
                    aria-label={`Where to put the ${code.issuer} code`}
                    className={cn(
                      inputClasses,
                      "bg-surface text-fg h-9 w-56 text-sm",
                    )}
                  >
                    <option value="new" className="bg-surface text-fg">
                      New login item
                    </option>
                    <option value="skip" className="bg-surface text-fg">
                      Do not import
                    </option>
                    {logins.map((login) => (
                      <option
                        key={login.id}
                        value={login.id}
                        className="bg-surface text-fg"
                      >
                        {otpField(login.data)?.value
                          ? "Replace the code in"
                          : "Add to"}{" "}
                        {login.data.name}
                        {login.data.username ? ` (${login.data.username})` : ""}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        ) : null}
        {skipped > 0 ? (
          <p className="text-fg-muted text-sm">
            {skipped} {skipped === 1 ? "entry was" : "entries were"} skipped:
            counter-based (HOTP), Steam or other codes Secrets cannot make.
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={saving}
            disabled={count === 0}
            onClick={() => void run()}
          >
            Import {count > 0 ? count : ""} {count === 1 ? "code" : "codes"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
