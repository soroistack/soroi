import { Plus, Trash2 } from "lucide-react";
import { Button } from "../buttons/Button";
import { IconButton } from "../buttons/IconButton";
import { DetailList } from "../display/DetailList";
import { MoneyInput } from "./MoneyInput";
import { QuantityStepper } from "./QuantityStepper";
import { TextInput } from "./TextInput";

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  // Price of one unit, with VAT, in cents.
  unitPriceCents: number;
}

interface LineItemsEditorProps {
  items: readonly LineItem[];
  onItemsChange: (items: LineItem[]) => void;
  // Percent, e.g. 24. Prices include VAT; the totals split it out.
  vatRate: number;
  formatMoney: (cents: number) => string;
  labels?: Partial<Record<"description" | "quantity" | "price" | "add" | "net" | "vat" | "total", string>>;
}

const defaultLabels = {
  description: "Description",
  quantity: "Qty",
  price: "Price",
  add: "Add row",
  net: "Without VAT",
  vat: "VAT",
  total: "Total",
};

// Editable rows for invoices and offers, with net, VAT and total below.
export function LineItemsEditor({
  items,
  onItemsChange,
  vatRate,
  formatMoney,
  labels: labelOverrides,
}: LineItemsEditorProps) {
  const labels = { ...defaultLabels, ...labelOverrides };
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
  const net = Math.round(total / (1 + vatRate / 100));
  const update = (id: string, patch: Partial<LineItem>) =>
    onItemsChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <div className="flex flex-col gap-4">
      <div className="text-fg-subtle hidden grid-cols-[minmax(0,1fr)_7.5rem_8rem_6rem_2.25rem] gap-3 text-xs md:grid">
        <span>{labels.description}</span>
        <span>{labels.quantity}</span>
        <span>{labels.price}</span>
        <span className="text-right">{labels.total}</span>
        <span />
      </div>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="border-line rounded-control grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border p-3 md:grid-cols-[minmax(0,1fr)_7.5rem_8rem_6rem_2.25rem] md:border-0 md:p-0"
          >
            <TextInput
              aria-label={labels.description}
              value={item.description}
              onChange={(event) => update(item.id, { description: event.target.value })}
              className="col-span-3 md:col-span-1"
            />
            <QuantityStepper
              value={item.quantity}
              min={1}
              onValueChange={(quantity) => update(item.id, { quantity })}
            />
            <MoneyInput
              aria-label={labels.price}
              value={item.unitPriceCents}
              onValueChange={(cents) => update(item.id, { unitPriceCents: cents ?? 0 })}
            />
            <span className="text-right text-sm font-medium tabular-nums max-md:order-last max-md:col-span-3">
              {formatMoney(item.quantity * item.unitPriceCents)}
            </span>
            <IconButton
              icon={Trash2}
              label="Remove row"
              onClick={() => onItemsChange(items.filter((row) => row.id !== item.id))}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <Button
          icon={Plus}
          onClick={() =>
            onItemsChange([
              ...items,
              { id: crypto.randomUUID(), description: "", quantity: 1, unitPriceCents: 0 },
            ])
          }
        >
          {labels.add}
        </Button>
        <DetailList
          className="sm:w-72"
          items={[
            { label: labels.net, value: formatMoney(net) },
            { label: `${labels.vat} ${vatRate}%`, value: formatMoney(total - net) },
            { label: labels.total, value: formatMoney(total), emphasis: true },
          ]}
        />
      </div>
    </div>
  );
}
