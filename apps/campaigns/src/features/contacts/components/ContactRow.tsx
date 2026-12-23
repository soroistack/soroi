import type { ContactItem } from "~/features/contacts/server/service";
import { ContactChip } from "~/features/contacts/components/ContactChip";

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
        className="hover:bg-raised/70 rounded-control grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-3 py-2.5 text-left text-sm transition-colors sm:grid-cols-[1.4fr_1fr_1fr_7.5rem]"
      >
        <span className="truncate font-medium">{item.address}</span>
        <span className="text-fg-muted order-3 truncate sm:order-none">
          {item.name}
        </span>
        <span className="text-fg-muted order-4 truncate text-right sm:order-none sm:text-left">
          {item.tags.join(", ")}
        </span>
        <span className="justify-self-end sm:justify-self-start">
          <ContactChip status={item.status} />
        </span>
      </button>
    </li>
  );
}
