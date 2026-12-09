import type { ReactNode } from "react";
import type { MessageValues } from "~/features/i18n/message-format";
import type { MessageKey } from "~/features/i18n/messages";
import { Fragment } from "react";
import { parseMessage, renderMessage } from "~/features/i18n/message-format";
import { useT } from "~/features/i18n/use-t";

// Marks where a React node goes inside the rendered text. No message contains it.
const MARK = String.fromCharCode(0);
const NODE_SLOT = new RegExp(`${MARK}([A-Za-z0-9_]+)${MARK}`);

// A text with <tags>, e.g. "Run <code>pnpm build</code> first." Each tag maps to an element.
// `nodes` puts a React element where the text has {name}.
export function Rich({
  id,
  values = {},
  tags = {},
  nodes = {},
}: {
  id: MessageKey;
  values?: MessageValues;
  tags?: Record<string, (children: ReactNode) => ReactNode>;
  nodes?: Record<string, ReactNode>;
}) {
  const t = useT();
  const placeholders = Object.fromEntries(
    Object.keys(nodes).map((name) => [name, `${MARK}${name}${MARK}`]),
  );
  const parts = renderMessage<ReactNode>(
    parseMessage(t.source(id)),
    t.locale,
    { ...values, ...placeholders },
    {
      text: (value) => {
        if (!value.includes(MARK)) return value;
        return value
          .split(NODE_SLOT)
          .map((piece, index) => (index % 2 === 1 ? nodes[piece] : piece));
      },
      tag: (name, children) => {
        const render = tags[name];
        return render ? render(children) : children;
      },
    },
  );
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>{part}</Fragment>
      ))}
    </>
  );
}
