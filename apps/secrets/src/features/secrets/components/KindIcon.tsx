import type { SecretKind } from "~/features/secrets/secret-kinds";
import { FileCode2, KeyRound, StickyNote, UserRound } from "lucide-react";
import { KINDS } from "~/features/secrets/secret-kinds";

const ICONS = {
  login: UserRound,
  api_key: KeyRound,
  env: FileCode2,
  note: StickyNote,
};

export function KindIcon({ kind }: { kind: SecretKind }) {
  const Icon = ICONS[kind];
  return (
    <span
      title={KINDS[kind].label}
      className="rounded-control bg-accent/10 text-accent grid size-8 shrink-0 place-items-center"
    >
      <Icon className="size-4" />
    </span>
  );
}
