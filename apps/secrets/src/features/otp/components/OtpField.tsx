import { useId, useState } from "react";
import { parseMigrationLink, parseOtp } from "@soroi/secrets-crypto";
import { cn, inputClasses } from "@soroi/ui";
import { OtpCode } from "~/features/otp/components/OtpCode";
import { QrButtons } from "~/features/otp/components/QrButtons";
import { QrScanner } from "~/features/otp/components/QrScanner";
import { decodeQrImage, imageFromClipboard } from "~/features/otp/qr-decode";

// A Google Authenticator export QR code with one account is fine here. More go to the import.
function keyFromQr(text: string) {
  if (!/^otpauth-migration:/i.test(text)) return { key: text };
  try {
    const { codes } = parseMigrationLink(text);
    if (codes.length === 1) return { key: codes[0]!.otp };
    return {
      error: `This QR code holds ${codes.length} codes. Use "Import 2FA codes" on the vault page.`,
    };
  } catch (cause) {
    return { error: (cause as Error).message };
  }
}

export function OtpField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = value.trim() ? parseOtp(value) !== null : null;

  function applyQr(text: string) {
    const found = keyFromQr(text);
    if (found.key) {
      onChange(found.key);
      setError(null);
      return true;
    }
    setError(found.error ?? null);
    return false;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm font-medium">
        <label htmlFor={id}>2FA code</label>
        <QrButtons
          onCamera={() => setScanning(true)}
          onImageText={applyQr}
          onError={setError}
        />
      </div>
      {scanning ? (
        <QrScanner
          hint="Hold the site's 2FA QR code in front of the camera."
          onCode={applyQr}
          onClose={() => setScanning(false)}
        />
      ) : null}
      <input
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setError(null);
        }}
        onPaste={(event) => {
          const image = imageFromClipboard(event);
          if (!image) return;
          event.preventDefault();
          void decodeQrImage(image).then((text) =>
            text ? applyQr(text) : setError("No QR code in the pasted image."),
          );
        }}
        placeholder="Paste the setup key, an otpauth:// link or a QR screenshot"
        autoComplete="off"
        spellCheck={false}
        className={cn(inputClasses, "h-10 font-mono")}
      />
      {error ? <p className="text-danger text-sm">{error}</p> : null}
      {valid === false && !error ? (
        <p className="text-danger text-sm">This is not a 2FA setup key.</p>
      ) : null}
      {valid ? (
        <div className="text-fg-muted flex items-center gap-2 text-sm">
          Code now
          <OtpCode value={value} />
        </div>
      ) : null}
    </div>
  );
}
