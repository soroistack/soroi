import type {
  CreateOptionsData,
  ServerTypeOption,
} from "~/features/servers/server-outputs";
import type { ServerTypeGroup } from "~/features/servers/servers";
import { useState } from "react";
import { Lock } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { ServerTypeTile } from "~/features/servers/components/ServerTypeTile";
import { SERVER_TYPE_GROUPS } from "~/features/servers/servers";
import { Alert } from "~/ui/Alert";
import { Tabs } from "~/ui/Tabs";

interface ServerTypePickerProps {
  serverTypes: CreateOptionsData["serverTypes"];
  location: string;
  city: string;
  value: string | null;
  onChange: (name: string) => void;
}

const GROUP_ORDER: ServerTypeGroup[] = [
  "shared",
  "regular",
  "dedicated",
  "arm",
];

export function ServerTypePicker({
  serverTypes,
  location,
  city,
  value,
  onChange,
}: ServerTypePickerProps) {
  const t = useT();
  const selectedGroup = serverTypes.find((type) => type.name === value)?.group;
  const [group, setGroup] = useState<ServerTypeGroup>(
    selectedGroup ?? "shared",
  );
  const groups = GROUP_ORDER.filter((key) =>
    serverTypes.some((type) => type.group === key),
  );

  function list(types: ServerTypeOption[]) {
    const lock = types.find((type) => type.locked)?.locked;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-fg-muted text-sm">
          {SERVER_TYPE_GROUPS[types[0]?.group ?? "shared"].description}
        </p>
        {lock ? (
          <Alert tone="info">
            <span className="inline-flex items-center gap-2">
              <Lock aria-hidden className="size-4" />
              {lock}
            </span>
          </Alert>
        ) : null}
        <div
          role="radiogroup"
          aria-label={t("servers.serverTypePicker.serverType")}
          className="flex flex-col gap-2"
        >
          {types.map((type) => (
            <ServerTypeTile
              key={type.name}
              type={type}
              location={location}
              city={city}
              selected={type.name === value}
              onSelect={() => onChange(type.name)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <Tabs
      value={group}
      onValueChange={setGroup}
      tabs={groups.map((key) => ({
        value: key,
        label: (
          <span className="inline-flex items-center gap-1.5">
            {SERVER_TYPE_GROUPS[key].label}
            {key === "dedicated" &&
            serverTypes.some((type) => type.group === key && type.locked) ? (
              <Lock
                aria-label={t("servers.serverTypePicker.locked")}
                className="size-3.5"
              />
            ) : null}
          </span>
        ),
        content: list(serverTypes.filter((type) => type.group === key)),
      }))}
    />
  );
}
