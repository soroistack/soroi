import { Code } from "@kaarel/admin-ui";
import { money } from "./orders-data";

const items = [
  { sku: "TOTE-NAT-01", name: "Linen tote bag", quantity: 1, priceCents: 1800 },
  { sku: "MUG-SND-12", name: "Ceramic mug, sand", quantity: 1, priceCents: 1240 },
  { sku: "NB-A5-DOT", name: "Dot-grid notebook, A5", quantity: 1, priceCents: 984 },
];

// App-specific markup. The package has no line-item component yet.
export function OrderItems() {
  return (
    <ul className="divide-line divide-y">
      {items.map((item) => (
        <li key={item.sku} className="flex items-center gap-4 px-5 py-3">
          <span className="bg-muted rounded-control size-11 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium">{item.name}</span>
            <Code className="text-fg-subtle text-xs">{item.sku}</Code>
          </span>
          <span className="text-fg-muted text-xs tabular-nums max-sm:hidden">
            {item.quantity} × {money.format(item.priceCents / 100)}
          </span>
          <span className="w-20 text-right text-sm font-medium tabular-nums">
            {money.format((item.quantity * item.priceCents) / 100)}
          </span>
        </li>
      ))}
    </ul>
  );
}
