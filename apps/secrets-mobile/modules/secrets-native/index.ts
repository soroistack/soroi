import { requireOptionalNativeModule } from "expo";

/** One login as the autofill extension and service see it. Written only while the vault is open. */
export type AutofillEntry = {
  id: string;
  name: string;
  urls: string[];
  username: string;
  password: string;
  /** The otpauth:// link of the 2FA code. The extension and service make the code at fill time. */
  totp?: string;
};

type SecretsNative = {
  /** Argon2id on a background thread. Bytes travel as standard base64. */
  argon2id(
    password: string,
    salt: string,
    memoryKiB: number,
    iterations: number,
    parallelism: number,
    length: number,
  ): Promise<string>;
  /** When the phone last started, in ms since 1970. */
  bootTime(): number;
  /** Copies to this device only and clears the clipboard after `seconds`. */
  copySecret(text: string, seconds: number): Promise<void>;
  /** Seals the logins with a hardware key that only biometrics open. */
  writeAutofill(entriesJson: string): Promise<void>;
  clearAutofill(): Promise<void>;
  autofillEnabled(): Promise<boolean>;
  openAutofillSettings(): Promise<void>;
};

// Null in Expo Go and on the web. Callers fall back to slower or weaker paths.
export const secretsNative =
  requireOptionalNativeModule<SecretsNative>("SecretsNative");
