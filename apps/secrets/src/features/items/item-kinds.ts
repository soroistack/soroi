import type { FieldType, ItemData, ItemKind } from "@soroi/secrets-crypto";

export interface KindField {
  id: string;
  label: string;
  type: FieldType;
  multiline?: boolean;
}

// The main secret field of each kind. Copy takes this value.
export const ITEM_KINDS: Record<
  ItemKind,
  { label: string; field: KindField; url: boolean; username: boolean }
> = {
  login: {
    label: "Login",
    field: { id: "password", label: "Password", type: "secret" },
    url: true,
    username: true,
  },
  api_key: {
    label: "API key",
    field: { id: "key", label: "Key", type: "secret" },
    url: true,
    username: false,
  },
  env: {
    label: "Env file",
    field: { id: "env", label: "Contents", type: "secret", multiline: true },
    url: false,
    username: false,
  },
  note: {
    label: "Note",
    field: { id: "text", label: "Text", type: "secret", multiline: true },
    url: false,
    username: false,
  },
};

export function primaryValue(data: ItemData) {
  const id = ITEM_KINDS[data.kind]?.field.id;
  return data.fields.find((field) => field.id === id)?.value ?? "";
}

export const ITEM_KIND_LIST = Object.keys(ITEM_KINDS) as ItemKind[];
