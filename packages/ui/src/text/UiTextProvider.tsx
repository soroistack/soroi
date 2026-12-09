import type { ReactNode } from "react";
import type { UiText } from "./ui-text";
import { UI_TEXT, UiTextContext } from "./ui-text";

export function UiTextProvider({
  text,
  children,
}: {
  text: Partial<UiText>;
  children: ReactNode;
}) {
  return (
    <UiTextContext.Provider value={{ ...UI_TEXT, ...text }}>
      {children}
    </UiTextContext.Provider>
  );
}
