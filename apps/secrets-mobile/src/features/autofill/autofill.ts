import type { ViewItem } from "~/features/vault/view";
import { mainSecret } from "~/features/items/item";

import type { AutofillEntry } from "../../../modules/secrets-native";
import { secretsNative } from "../../../modules/secrets-native";

export const autofillSupported = secretsNative !== null;

/** Logins with a site and a password or a 2FA code. Only these go to the sealed autofill file. */
export function autofillEntries(items: ViewItem[]): AutofillEntry[] {
  return items
    .filter(
      (item) =>
        !item.deletedAt &&
        item.data.kind === "login" &&
        item.data.urls.length > 0,
    )
    .flatMap((item) => {
      const password = mainSecret(item.data)?.value ?? "";
      const totp = item.data.fields.find(
        (field) => field.type === "totp" && field.value,
      )?.value;
      if (!password && !totp) return [];
      return [
        {
          id: item.id,
          name: item.data.name,
          urls: item.data.urls,
          username: item.data.username,
          password,
          ...(totp ? { totp } : {}),
        },
      ];
    });
}

export async function writeAutofill(items: ViewItem[]) {
  await secretsNative?.writeAutofill(JSON.stringify(autofillEntries(items)));
}

export async function clearAutofill() {
  await secretsNative?.clearAutofill();
}
