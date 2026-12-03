// Every member of a workspace has a colour, so people tell each other apart at a glance.
// A person can pick one per workspace in Soroi Account. Everyone else gets one automatically.
export const memberColors = [
  { id: "rose", name: "Rose", hue: 15 },
  { id: "orange", name: "Orange", hue: 55 },
  { id: "amber", name: "Amber", hue: 85 },
  { id: "lime", name: "Lime", hue: 128 },
  { id: "green", name: "Green", hue: 155 },
  { id: "teal", name: "Teal", hue: 190 },
  { id: "sky", name: "Sky", hue: 230 },
  { id: "indigo", name: "Indigo", hue: 268 },
  { id: "violet", name: "Violet", hue: 300 },
  { id: "pink", name: "Pink", hue: 340 },
] as const;

export type MemberColorId = (typeof memberColors)[number]["id"];

export type MemberColorSource = {
  userId: string;
  // The colour the person picked in this workspace, or null for automatic.
  color: string | null;
  joinedAt: Date | string;
};

export function isMemberColor(value: unknown): value is MemberColorId {
  return memberColors.some((color) => color.id === value);
}

export function memberHue(id: MemberColorId) {
  return memberColors.find((color) => color.id === id)?.hue ?? 230;
}

function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Colours for all members of one workspace. Picked colours stay. Automatic ones go in join order:
 * each person starts at a colour from a hash of the workspace and user id, then takes the next one
 * that fewest people use. So two members share a colour only when all ten are taken, and an
 * automatic colour stays the same while the people before it stay.
 */
export function assignMemberColors(
  workspaceId: string,
  members: MemberColorSource[],
) {
  const result = new Map<string, MemberColorId>();
  const uses = new Map<MemberColorId, number>(
    memberColors.map((color) => [color.id, 0]),
  );
  for (const member of members) {
    if (!isMemberColor(member.color)) continue;
    result.set(member.userId, member.color);
    uses.set(member.color, (uses.get(member.color) ?? 0) + 1);
  }
  const automatic = members
    .filter((member) => !isMemberColor(member.color))
    .sort(
      (a, b) =>
        new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime() ||
        a.userId.localeCompare(b.userId),
    );
  for (const member of automatic) {
    const start = hash(`${workspaceId}:${member.userId}`) % memberColors.length;
    const least = Math.min(...uses.values());
    let pick: MemberColorId = memberColors[start]?.id ?? "sky";
    for (let step = 0; step < memberColors.length; step++) {
      const candidate = memberColors[(start + step) % memberColors.length]?.id;
      if (candidate && uses.get(candidate) === least) {
        pick = candidate;
        break;
      }
    }
    result.set(member.userId, pick);
    uses.set(pick, (uses.get(pick) ?? 0) + 1);
  }
  return result;
}

export type ColoredMember = {
  user: { id: string };
  color: string | null;
  joinedAt: Date | string;
};

/** Colours by user id, from the member list that auth.workspaces.members() returns. */
export function colorsOfMembers(workspaceId: string, members: ColoredMember[]) {
  return assignMemberColors(
    workspaceId,
    members.map((member) => ({
      userId: member.user.id,
      color: member.color,
      joinedAt: member.joinedAt,
    })),
  );
}

/** The signed-in person's colour in a workspace. Pass auth.workspaces of @soroi/auth. */
export async function viewerColor(
  workspaces: {
    members(input?: { workspaceId?: string }): Promise<ColoredMember[]>;
  },
  workspaceId: string | null | undefined,
  userId: string,
): Promise<MemberColorId | null> {
  if (!workspaceId) return null;
  const members = await workspaces.members({ workspaceId });
  return colorsOfMembers(workspaceId, members).get(userId) ?? null;
}
