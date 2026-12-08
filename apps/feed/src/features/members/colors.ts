import type { MemberColorId } from "@soroi/suite";
import { memberColors } from "@soroi/suite";

// Friends share no workspace, so a person's colour comes from their id: the same in every group.
export function colorOf(userId: string): MemberColorId {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return memberColors[hash % memberColors.length]!.id;
}
