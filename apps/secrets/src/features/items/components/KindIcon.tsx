import type { ItemKind } from "@soroi/secrets-crypto";
import { FileCode2, KeyRound, StickyNote, UserRound } from "lucide-react";
import { ITEM_KINDS } from "~/features/items/item-kinds";

const ICONS = {
  login: UserRound,
  api_key: KeyRound,
  env: FileCode2,
  note: StickyNote,
};

export function KindIcon({ kind }: { kind: ItemKind }) {
  const Icon = ICONS[kind];
  return (
    <span
      title={ITEM_KINDS[kind].label}
      className="rounded-control bg-accent/10 text-accent grid size-8 shrink-0 place-items-center"
    >
      <Icon className="size-4" />
    </span>
  );
}
