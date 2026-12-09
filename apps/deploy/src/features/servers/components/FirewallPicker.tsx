import type { Translate } from "~/features/i18n/translator";
import type { LinkableFirewall } from "~/features/servers/server-outputs";
import { DEFAULT_FIREWALL_NAME } from "~/features/firewalls/firewalls";
import { Checkbox } from "~/ui/Checkbox";
import { useT } from "~/features/i18n/use-t";

interface FirewallPickerProps {
  firewalls: LinkableFirewall[];
  // Picked firewall IDs. Empty means the "default" firewall.
  value: string[];
  max: number;
  onChange: (ids: string[]) => void;
}

function rulesLabel(t: Translate, count: number) {
  return count === 0
    ? t("servers.firewallPicker.noRules")
    : t("counts.rules", { count: count });
}

export function FirewallPicker({
  firewalls,
  value,
  max,
  onChange,
}: FirewallPickerProps) {
  const t = useT();
  const t = useT();
  const existingDefault = firewalls.find(
    (firewall) => firewall.name === DEFAULT_FIREWALL_NAME,
  );
  const usesDefault = value.length === 0;
  const full = value.length >= max;

  // An existing "default" stays picked when the person adds another firewall.
  function toggle(id: string, checked: boolean) {
    const base = usesDefault && existingDefault ? [existingDefault.id] : value;
    onChange(checked ? [...base, id] : base.filter((entry) => entry !== id));
  }

  return (
    <ul className="flex flex-col gap-2">
      {existingDefault ? null : (
        <li className="rounded-control border-line bg-raised/35 border px-3.5 py-2.5">
          <Checkbox
            checked={usesDefault}
            onCheckedChange={(checked) => {
              if (checked) onChange([]);
            }}
            label={
              <span className="flex min-w-0 flex-col">
                <span className="text-fg">{DEFAULT_FIREWALL_NAME}</span>
                <span className="text-fg-subtle text-xs">
                  {t("servers.firewallPicker.newAllowsSsh22")}</span>
              </span>
            }
            className="w-full"
          />
        </li>
      )}
      {firewalls.map((firewall) => {
        const checked =
          value.includes(firewall.id) ||
          (usesDefault && firewall.id === existingDefault?.id);
        return (
          <li
            key={firewall.id}
            className="rounded-control border-line bg-raised/35 border px-3.5 py-2.5"
          >
            <Checkbox
              checked={checked}
              disabled={!checked && full}
              onCheckedChange={(next) => toggle(firewall.id, next)}
              label={
                <span className="flex min-w-0 flex-col">
                  <span className="text-fg">{firewall.name}</span>
                  <span className="text-fg-subtle text-xs">
                    {rulesLabel(t, firewall.ruleCount)}
                  </span>
                </span>
              }
              className="w-full"
            />
          </li>
        );
      })}
    </ul>
  );
}
