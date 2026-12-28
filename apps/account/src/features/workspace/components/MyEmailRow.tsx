import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { setMyEmail } from "~/features/workspace/functions";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";
import { SettingRow } from "~/ui/SettingRow";

export function MyEmailRow({
  workspaceName,
  picked,
  main,
  extra,
}: {
  workspaceName: string;
  picked: string | null;
  main: string;
  extra: string[];
}) {
  const router = useRouter();
  const [choice, setChoice] = useState(picked ?? main);
  const [pending, setPending] = useState(false);

  const pick = async (email: string) => {
    const before = choice;
    setChoice(email);
    setPending(true);
    const result = await setMyEmail({
      data: { email: email === main ? null : email },
    }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      setChoice(before);
      toast.error("Could not save. Reload the page and try again.");
      return;
    }
    toast.success(`${workspaceName} shows ${email}`);
    await router.invalidate();
  };

  return (
    <SettingRow
      label="Your e-mail here"
      value={
        extra.length ? (
          `People in ${workspaceName} see this address in every Soroi app.`
        ) : (
          <>
            People in {workspaceName} see {main}. Add another e-mail on the{" "}
            <Link to="/profile" className="text-accent hover:underline">
              Profile page
            </Link>{" "}
            to show it here.
          </>
        )
      }
      action={
        extra.length ? (
          <select
            aria-label="Your e-mail here"
            value={choice}
            disabled={pending}
            onChange={(event) => void pick(event.target.value)}
            className={cn(inputClasses, "h-10 max-w-72")}
          >
            <option value={main}>{main} (main)</option>
            {extra.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </select>
        ) : null
      }
    />
  );
}
