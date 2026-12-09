import type { MessageValues } from "~/features/i18n/message-format";
import type { MessageKey } from "~/features/i18n/messages";
import { useT } from "~/features/i18n/use-t";

// For text in JSX built outside a component, such as table column headers.
export function Msg({
  id,
  values,
}: {
  id: MessageKey;
  values?: MessageValues;
}) {
  return useT()(id, values);
}
