import { Segmented } from "~/features/ui/components/Segmented";

const OPTIONS = [
  ["wifi", "Wi-Fi only"],
  ["any", "Also mobile data"],
] as const;

export function NetworkChoice({
  wifiOnly,
  onChange,
}: {
  wifiOnly: boolean;
  onChange: (wifiOnly: boolean) => void;
}) {
  return (
    <Segmented
      options={OPTIONS}
      value={wifiOnly ? "wifi" : "any"}
      onChange={(value) => onChange(value === "wifi")}
    />
  );
}
