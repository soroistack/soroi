import { grete } from "~/features/landing/demo-mails";

const lines = [
  ["Ethiopia Guji, 2 x 250 g", "23.80 €"],
  ["House espresso, 1 kg", "21.90 €"],
];

// The e-mail as the customer reads it.
export function Receipt() {
  return (
    <div className="bg-raised/60 rounded-control flex flex-col gap-3 p-4 text-sm">
      <div>
        <p className="font-semibold">{grete.subject}</p>
        <p className="text-fg-muted">Kask & Tamm Coffee</p>
      </div>
      <dl className="flex flex-col gap-1">
        {lines.map(([item, price]) => (
          <div key={item} className="flex justify-between gap-4">
            <dt>{item}</dt>
            <dd className="tabular-nums">{price}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">45.70 €</dd>
        </div>
      </dl>
      <p>We post your coffee tomorrow.</p>
    </div>
  );
}
