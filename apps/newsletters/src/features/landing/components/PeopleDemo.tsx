import { useState } from "react";
import { cn } from "@soroi/ui";
import { TagPicker } from "~/features/newsletters/components/TagPicker";

const contacts = [
  { address: "grete.saar@kodupost.ee", tags: ["shop"] },
  { address: "peeter.magi@kodupost.ee", tags: ["shop", "subscription"] },
  { address: "kohvik.ruut@kodupost.ee", tags: ["cafe"] },
  { address: "liis.pihlak@kodupost.ee", tags: ["shop", "subscription"] },
  { address: "sadama.kohvik@kodupost.ee", tags: ["cafe", "subscription"] },
  { address: "andres.lepp@kodupost.ee", tags: ["shop"], out: "Unsubscribed" },
  { address: "vana.kohvik@kodupost.ee", tags: ["cafe"], out: "Bounced" },
  { address: "marco.kask@kodupost.ee", tags: ["shop"], out: "No consent" },
];

export function PeopleDemo() {
  const [tags, setTags] = useState<string[]>([]);
  const isPicked = (contact: (typeof contacts)[number]) =>
    !tags.length || contact.tags.some((tag) => tags.includes(tag));
  const count = contacts.filter((item) => isPicked(item) && !item.out).length;
  return (
    <div className="flex flex-col gap-5">
      <TagPicker
        known={["cafe", "shop", "subscription"]}
        tags={tags}
        onChange={setTags}
      />
      <p aria-live="polite" className="text-title font-medium tabular-nums">
        Goes to {count} people
      </p>
      <ul className="flex flex-col text-sm">
        {contacts.map((contact) => (
          <li
            key={contact.address}
            className={cn(
              "flex justify-between gap-4 py-2 transition-opacity duration-200",
              isPicked(contact) ? null : "opacity-30",
            )}
          >
            <span
              className={cn(
                "min-w-0 truncate",
                contact.out ? "text-fg-subtle line-through" : "font-medium",
              )}
            >
              {contact.address}
            </span>
            <span className="text-fg-muted shrink-0">
              {contact.out ?? contact.tags.join(", ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
