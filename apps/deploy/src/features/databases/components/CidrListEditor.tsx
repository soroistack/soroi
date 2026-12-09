import { useState } from "react";
import { Plus, X } from "lucide-react";
import { cidrSchema, MAX_ALLOWED_CIDRS } from "~/features/databases/databases";
import { useT } from "~/features/i18n/use-t";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";

interface CidrListEditorProps {
  value: readonly string[];
  onChange: (next: string[]) => void;
}

// The IP ranges that may reach the database from the internet.
export function CidrListEditor({ value, onChange }: CidrListEditorProps) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  function add() {
    const raw = draft.trim();
    // A single address means just that address.
    const candidate = raw.includes("/")
      ? raw
      : `${raw}/${raw.includes(":") ? 128 : 32}`;
    const parsed = cidrSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          t("databases.cidrListEditor.enterAnIpRange"),
      );
      return;
    }
    const cidr = parsed.data;
    if (value.includes(cidr)) {
      setError(
        t(
          "databases.cidrListEditor.thisRangeIsIn",
        ),
      );
      return;
    }
    setError(null);
    setDraft("");
    onChange([...value, cidr]);
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label={t("databases.cidrListEditor.allowedIpRanges")}
        >
          {value.map((cidr) => (
            <li
              key={cidr}
              className="bg-raised rounded-chip border-line flex items-center gap-1 border py-0.5 pr-0.5 pl-2 font-mono text-[0.8125rem]"
            >
              {cidr}
              <IconButton
                label={t("databases.cidrListEditor.remove|Remove {cidr}", { cidr })}
                size="sm"
                icon={<X />}
                onClick={() =>
                  onChange(value.filter((entry) => entry !== cidr))
                }
              />
            </li>
          ))}
        </ul>
      ) : null}
      <Field
        label={t("databases.cidrListEditor.allowedIpRange")}
        hint={t("databases.cidrListEditor.oneAddressLike203")}
        error={error}
      >
        <div className="flex gap-2">
          <Input
            mono
            autoComplete="off"
            placeholder="203.0.113.7"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button disabled={value.length >= MAX_ALLOWED_CIDRS} onClick={add}>
            <Plus />
            {t("databases.cidrListEditor.add")}
          </Button>
        </div>
      </Field>
    </div>
  );
}
