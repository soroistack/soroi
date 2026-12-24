import { useState } from "react";
import { fromB64url, sealItem } from "@soroi/secrets-crypto";
import { cn, inputClasses } from "@soroi/ui";
import { ITEM_KINDS } from "~/features/items/item-kinds";
import { DEMO_IDS, DEMO_KEY, FIRST_BOX } from "~/features/landing/first-box";

const FIELDS = [
  { id: "name", label: "Name" },
  { id: "username", label: "Username" },
  { id: "password", label: "Password" },
] as const;

// The visitor writes an item, and the box next to it is what the app would send to the server.
export function SealedDemo() {
  const [form, setForm] = useState({
    name: "Sauna door code",
    username: "Mari",
    password: "ask-the-birch-tree",
  });
  const [box, setBox] = useState(FIRST_BOX);

  function change(id: keyof typeof form, value: string) {
    const next = { ...form, [id]: value };
    setForm(next);
    setBox(
      sealItem(fromB64url(DEMO_KEY), DEMO_IDS, {
        kind: "login",
        name: next.name,
        urls: [],
        username: next.username,
        fields: [{ ...ITEM_KINDS.login.field, value: next.password }],
        notes: "",
        tags: [],
      }),
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="secrets-panel rounded-panel flex flex-col gap-4 p-4 sm:p-6">
        <p className="text-fg-muted text-sm font-medium">In your browser</p>
        {FIELDS.map((field) => (
          <label key={field.id} className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{field.label}</span>
            <input
              value={form[field.id]}
              onChange={(event) => change(field.id, event.target.value)}
              maxLength={60}
              autoComplete="off"
              spellCheck={false}
              className={cn(
                inputClasses,
                "h-10",
                field.id === "password" && "font-mono",
              )}
            />
          </label>
        ))}
      </div>
      <div className="secrets-box rounded-panel flex flex-col gap-4 p-4 sm:p-6">
        <p className="text-sm font-medium opacity-75">On the server</p>
        <p className="line-clamp-12 font-mono text-xs leading-5 break-all">
          {box}
        </p>
      </div>
    </div>
  );
}
