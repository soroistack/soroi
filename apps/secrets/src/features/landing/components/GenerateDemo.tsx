import { useId, useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Dices } from "lucide-react";
import { generatePassword } from "~/features/items/generate-password";
import { schoolVersions } from "~/features/landing/demo-home";
import { formatTime } from "~/ui/format-time";

const SHOWN = 3;

// A login with its history: the visitor makes a new password and can go back to an old one.
export function GenerateDemo() {
  const id = useId();
  const [value, setValue] = useState(schoolVersions[0]!.value);
  const [versions, setVersions] = useState(schoolVersions);

  function save(next: string) {
    setValue(next);
    setVersions([
      { version: versions[0]!.version + 1, value: next, at: new Date() },
      ...versions,
    ]);
  }

  return (
    <div className="secrets-panel rounded-panel flex min-h-104 flex-col gap-6 p-4 sm:p-6">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (value !== versions[0]!.value) save(value);
        }}
      >
        <p className="font-display text-base font-medium tracking-tight">
          Edit School portal
        </p>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor={id}>Password</label>
            <button
              type="button"
              onClick={() => setValue(generatePassword())}
              className="text-fg-muted hover:text-fg flex h-8 cursor-pointer items-center gap-1 font-normal transition-colors duration-150"
            >
              <Dices className="size-3.5" />
              Generate
            </button>
          </div>
          <div className="flex gap-2">
            <input
              id={id}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
              autoComplete="off"
              spellCheck={false}
              className={cn(inputClasses, "h-10 font-mono")}
            />
            <Button type="submit" variant="primary">
              Save
            </Button>
          </div>
        </div>
      </form>
      <div className="flex flex-col gap-2">
        <p className="font-display text-base font-medium tracking-tight">
          History
        </p>
        <ol aria-live="polite" className="flex flex-col gap-1">
          {versions.slice(0, SHOWN).map((row, index) => (
            <li
              key={row.version}
              className={cn(
                "bg-raised/60 rounded-control flex min-h-14 items-center justify-between gap-3 px-3 py-2",
                row.version > schoolVersions.length && "secrets-arrive",
              )}
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-sm">Version {row.version}</span>
                <span className="text-fg-muted text-caption truncate">
                  {formatTime(row.at)} ·{" "}
                  {"•".repeat(Math.min(row.value.length, 12))}
                </span>
              </div>
              {index > 0 ? (
                <Button variant="secondary" onClick={() => save(row.value)}>
                  Restore
                </Button>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
