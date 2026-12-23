import type { MemberColorId } from "@soroi/suite";
import { memberTint } from "@soroi/ui";
import { initials } from "~/features/accounts/accounts";

const sizes = {
  sm: "size-5 text-2xs",
  md: "size-7 text-xs",
  lg: "size-9 text-xs",
};

export function Avatar({
  user,
  size = "sm",
}: {
  user: {
    name: string | null;
    email: string;
    image: string | null;
    color?: MemberColorId | null;
  } | null;
  size?: keyof typeof sizes;
}) {
  if (!user) {
    return (
      <span
        aria-hidden
        className={`border-fg-subtle/60 inline-block shrink-0 rounded-full border border-dashed ${sizes[size]}`}
      />
    );
  }
  const tint = user.color ? memberTint(user.color) : undefined;
  if (user.image) {
    return (
      <img
        style={
          tint ? { boxShadow: `0 0 0 2px ${tint.borderColor}` } : undefined
        }
        src={user.image}
        alt=""
        referrerPolicy="no-referrer"
        className={`bg-raised shrink-0 rounded-full object-cover ${sizes[size]}`}
      />
    );
  }
  return (
    <span
      aria-hidden
      style={
        tint
          ? { ...tint, boxShadow: `inset 0 0 0 1px ${tint.borderColor}` }
          : undefined
      }
      className={`bg-raised text-fg-muted grid shrink-0 place-items-center rounded-full font-mono ${sizes[size]}`}
    >
      {initials(user)}
    </span>
  );
}
