import { z } from "zod/v4";

export const SECRET_KINDS = ["login", "api_key", "env", "note"] as const;
export type SecretKind = (typeof SECRET_KINDS)[number];

export type HiddenField = {
  key: string;
  label: string;
  required: boolean;
  multiline?: boolean;
  mono?: boolean;
};

const notes: HiddenField = {
  key: "notes",
  label: "Notes",
  required: false,
  multiline: true,
};

// Hidden fields are sealed and need a reveal. Name, URL and username show in lists.
export const KINDS: Record<
  SecretKind,
  { label: string; hidden: HiddenField[]; url: boolean; username: boolean }
> = {
  login: {
    label: "Login",
    hidden: [
      { key: "password", label: "Password", required: true, mono: true },
      notes,
    ],
    url: true,
    username: true,
  },
  api_key: {
    label: "API key",
    hidden: [{ key: "value", label: "Key", required: true, mono: true }, notes],
    url: true,
    username: false,
  },
  env: {
    label: "Env file",
    hidden: [
      {
        key: "content",
        label: "Contents",
        required: true,
        multiline: true,
        mono: true,
      },
    ],
    url: false,
    username: false,
  },
  note: {
    label: "Note",
    hidden: [{ key: "text", label: "Text", required: true, multiline: true }],
    url: false,
    username: false,
  },
};

export const secretInput = z
  .object({
    kind: z.enum(SECRET_KINDS),
    name: z.string().trim().min(1, "Give the secret a name.").max(120),
    url: z.string().trim().max(500).optional(),
    username: z.string().trim().max(200).optional(),
    fields: z.record(z.string(), z.string().max(20_000)),
  })
  .superRefine((value, ctx) => {
    for (const field of KINDS[value.kind].hidden) {
      if (field.required && !value.fields[field.key]?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", field.key],
          message: `${field.label} is empty.`,
        });
      }
    }
  });

export type SecretInput = z.infer<typeof secretInput>;

// Drops fields the kind does not have, so a client cannot store extra hidden data.
export function cleanSecret(input: SecretInput) {
  const kind = KINDS[input.kind];
  const fields: Record<string, string> = {};
  for (const field of kind.hidden) {
    const value = input.fields[field.key] ?? "";
    if (value !== "") fields[field.key] = value;
  }
  return {
    kind: input.kind,
    name: input.name,
    url: kind.url && input.url ? input.url : null,
    username: kind.username && input.username ? input.username : null,
    fields,
  };
}

// The field that the row's copy button copies.
export function primaryField(kind: SecretKind) {
  return KINDS[kind].hidden[0]!.key;
}
