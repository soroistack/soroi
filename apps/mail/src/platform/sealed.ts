import type { Stored } from "@soroi/encryption";
import { openText, sealText } from "@soroi/encryption";
import { keys } from "~/platform/encryption";

// JSON sits in text columns, sealed or plain, so one rotation script fits every column.

/** `column` is the full name, like "mail.thread.head". */
export function seal(
  column: string,
  id: string,
  value: unknown,
): Stored<string> {
  return sealText(
    keys,
    column,
    id,
    typeof value === "string" ? value : JSON.stringify(value),
  );
}

export function open(column: string, id: string, value: Stored<string>) {
  return openText(keys, column, id, value);
}

export function openAs<T>(column: string, id: string, value: Stored<string>) {
  return JSON.parse(openText(keys, column, id, value)) as T;
}
