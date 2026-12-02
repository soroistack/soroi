import type { MemberColorId } from "@soroi/suite";
import { useState } from "react";
import { memberColors } from "@soroi/suite";
import { memberSwatch } from "@soroi/ui";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { setMyColor } from "~/features/workspace/functions";
import { Avatar } from "~/ui/Avatar";
import { cn } from "~/ui/class-names";
import { SettingRow } from "~/ui/SettingRow";

export function MyColorRow({
  workspaceName,
  me,
  picked,
  shown,
}: {
  workspaceName: string;
  me: { name: string | null; email: string };
  picked: MemberColorId | null;
  shown: MemberColorId | null;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState(picked);
  const [pending, setPending] = useState(false);
  const preview = choice ?? shown;

  const pick = async (color: MemberColorId | null) => {
    const before = choice;
    setChoice(color);
    setPending(true);
    try {
      await setMyColor({ data: { color } });
      await router.invalidate();
    } catch {
      setChoice(before);
      toast.error("Could not save. Reload the page and try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <SettingRow
      label={
        <span className="flex items-center gap-3">
          <Avatar
            name={me.name}
            email={me.email}
            color={preview}
            className="size-8"
          />
          Your colour
        </span>
      }
      value={`People in ${workspaceName} see it on your avatar in every Soroi app. Automatic picks one that nobody else in the workspace has.`}
    >
      <div
        role="radiogroup"
        aria-label="Your colour"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="radio"
          aria-checked={choice === null}
          disabled={pending}
          onClick={() => void pick(null)}
          className={cn(
            "rounded-control text-caption border-line text-fg-muted hover:text-fg h-8 cursor-pointer border px-3 transition-colors",
            choice === null && "border-line-strong text-fg bg-raised",
          )}
        >
          Automatic
        </button>
        {memberColors.map((color) => (
          <button
            key={color.id}
            type="button"
            role="radio"
            aria-checked={choice === color.id}
            aria-label={color.name}
            title={color.name}
            disabled={pending}
            onClick={() => void pick(color.id)}
            style={memberSwatch(color.id)}
            className={cn(
              "ring-offset-surface size-7 cursor-pointer rounded-full transition-shadow",
              choice === color.id ? "ring-fg ring-2 ring-offset-2" : "hover:ring-line-strong hover:ring-2 hover:ring-offset-2",
            )}
          />
        ))}
      </div>
    </SettingRow>
  );
}
