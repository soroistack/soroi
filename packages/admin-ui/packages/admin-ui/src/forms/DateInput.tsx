import type { ComponentProps } from "react";
import { TextInput } from "./TextInput";

type DateInputProps = Omit<ComponentProps<typeof TextInput>, "type"> & {
  withTime?: boolean;
};

// Native picker for the first version. Value is "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm" with time.
export function DateInput({ withTime, ...props }: DateInputProps) {
  return (
    <TextInput
      {...props}
      type={withTime ? "datetime-local" : "date"}
      className="tabular-nums"
    />
  );
}
