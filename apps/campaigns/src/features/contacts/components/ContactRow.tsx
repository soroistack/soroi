import type { ContactItem } from "~/features/contacts/server/service";
import { CONTACT_LABELS } from "~/features/contacts/contact-status";

export function ContactRow({
  item,
  onOpen,
}: {
  item: ContactItem;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-raised/70 rounded-control grid w-full cursor-pointer grid-cols-[1fr_auto] gap-x-6 px-3 py-2.5 text-left text-sm transition-colors sm:grid-cols-[3fr_2fr_2fr_7rem]"
      >
        <span className="truncate font-medium">{item.address}</span>
        <span className="text-fg-muted order-3 truncate sm:order-none">
          {item.name}
        </span>
        <span className="text-fg-muted order-4 truncate text-right sm:order-none sm:text-left">
          {item.tags.join(", ")}
        </span>
        <span className="text-fg-muted text-right">
          {item.status === "subscribed" ? null : CONTACT_LABELS[item.status]}
        </span>
      </button>
    </li>
  );
}
