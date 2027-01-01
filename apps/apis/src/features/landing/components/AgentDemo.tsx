import { useState } from "react";
import { PickButton } from "~/features/landing/components/PickButton";
import { CallLine } from "~/features/reference/components/CallLine";
import { InputRow } from "~/features/reference/components/InputRow";
import { StatusLine } from "~/features/reference/components/StatusLine";
import { CodeBlock } from "~/ui/CodeBlock";

const changes = [
  {
    name: "A new field",
    code: "  firewood: z.boolean().default(true),",
    page: (
      <ul>
        <InputRow
          input={{
            name: "firewood",
            type: "true or false",
            required: undefined,
            about:
              "A basket of birch. Comes with the booking unless you say no",
            example: true,
            options: undefined,
          }}
        />
      </ul>
    ),
  },
  {
    name: "A new error",
    code: "  if (tooSoon(wish.start)) return c.json({ error }, 422);",
    page: (
      <div className="flex flex-col gap-1 py-3">
        <StatusLine status={422} />
        <p className="text-fg-muted text-sm">
          The sauna needs 3 hours to get warm, so it is too late for this start
        </p>
      </div>
    ),
  },
  {
    name: "A new endpoint",
    code: `bookings.delete("/:id", signedIn, cancel);`,
    page: (
      <div className="flex flex-col items-start gap-1 py-3">
        <p className="text-sm font-medium">Cancel a booking</p>
        <CallLine method="DELETE" path="/bookings/{id}" />
        <p className="text-fg-muted text-sm">
          Your team sees it at once. The public page waits for your yes.
        </p>
      </div>
    ),
  },
];

// The reader picks a change in the code and sees what the page gets from it.
export function AgentDemo() {
  const [change, setChange] = useState(changes[0]!);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-1">
        {changes.map((item) => (
          <PickButton
            key={item.name}
            picked={item === change}
            onPick={() => setChange(item)}
          >
            {item.name}
          </PickButton>
        ))}
      </div>
      <div key={change.name} className="apis-step flex flex-col gap-4">
        <pre className="bg-add/10 text-add rounded-control px-4 py-3 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">
          {change.code.trim()}
        </pre>
        <div className="min-h-28">{change.page}</div>
      </div>
      <CodeBlock
        title="Ask your agent"
        value="Read the routes of this project and update its API in Soroi APIs."
      />
    </div>
  );
}
