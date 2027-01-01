import { useRef } from "react";
import { ChevronDown } from "lucide-react";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";

export function FromField({
  boxes,
  value,
  onChange,
}: {
  boxes: { box: number; address: string; sends: boolean }[];
  value: number;
  onChange: (box: number) => void;
}) {
  const field = useRef<HTMLSelectElement>(null);
  useKeys({
    from: () => {
      field.current?.focus();
      field.current?.showPicker();
    },
  });
  return (
    <label className="focus-within:bg-accent/12 hover:bg-raised/60 rounded-control flex items-center gap-2 px-3 transition-colors">
      <span className="text-fg-subtle w-11 shrink-0 text-sm">From</span>
      <span className="relative flex min-w-0 items-center">
        <select
          ref={field}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-10 min-w-0 cursor-pointer appearance-none pr-7 text-base outline-none"
        >
          {boxes.map((item) => (
            <option key={item.box} value={item.box}>
              {item.address}
              {item.sends ? "" : ", not connected yet"}
            </option>
          ))}
        </select>
        <ChevronDown className="text-fg-subtle pointer-events-none absolute right-0 size-4" />
      </span>
      <KeyHint id="from" className="ml-auto" />
    </label>
  );
}
