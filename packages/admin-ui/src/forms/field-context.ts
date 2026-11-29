import type { AriaAttributes } from "react";
import { createContext, useContext } from "react";

interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
}

export const FieldContext = createContext<FieldContextValue | null>(null);

// Inputs call this to pick up the id, hint and error state of the <Field> around them.
export function useFieldControl(
  props: Pick<AriaAttributes, "aria-describedby" | "aria-invalid"> & {
    id?: string;
  },
) {
  const field = useContext(FieldContext);
  return {
    id: props.id ?? field?.id,
    "aria-describedby": props["aria-describedby"] ?? field?.describedBy,
    "aria-invalid": props["aria-invalid"] ?? (field?.invalid || undefined),
  };
}
