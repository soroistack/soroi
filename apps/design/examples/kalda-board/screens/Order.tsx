import { useState } from "react";

import { Button, NavBar } from "../components";

const BREADS = [
  { name: "Kalda rye", price: 4.8, left: 6 },
  { name: "Spelt country", price: 5.2, left: 11 },
  { name: "Seeded", price: 5.6, left: 0 },
  { name: "Rhubarb bun", price: 2.9, left: 23 },
];
const SLOTS = ["7:30 to 9:00", "9:00 to 12:00", "12:00 to 18:00"];

export default function Order() {
  const [counts, setCounts] = useState<Record<string, number>>({
    "Kalda rye": 1,
    "Rhubarb bun": 4,
  });
  const [slot, setSlot] = useState(SLOTS[0]);
  const total = BREADS.reduce(
    (sum, item) => sum + (counts[item.name] ?? 0) * item.price,
    0,
  );
  return (
    <div className="flex flex-col">
      <NavBar />
      <main className="grid grid-cols-[1fr_400px] gap-16 px-16 pt-8 pb-24">
        <section className="flex flex-col gap-6">
          <h1 className="font-display text-5xl">Pre-order for Wednesday</h1>
          <p className="text-crust-700">
            Orders close at 20:00. You pay at pickup.
          </p>
          <ul className="divide-crust-200 flex flex-col divide-y">
            {BREADS.map((item) => (
              <li key={item.name} className="flex items-center gap-6 py-5">
                <div className="bg-crust-200 size-16 rounded-xl" />
                <div className="flex flex-1 flex-col">
                  <span className="font-display text-xl">{item.name}</span>
                  <span className="text-crust-700 text-sm">
                    {item.left === 0
                      ? "Sold out for Wednesday"
                      : `${item.left} left`}
                  </span>
                </div>
                <span className="w-16 text-right tabular-nums">
                  {item.price.toFixed(2)}
                </span>
                <div className="bg-crust-100 flex items-center gap-3 rounded-full p-1">
                  <button
                    className="hover:bg-crust-200 size-9 rounded-full"
                    onClick={() =>
                      setCounts({
                        ...counts,
                        [item.name]: Math.max(0, (counts[item.name] ?? 0) - 1),
                      })
                    }
                  >
                    −
                  </button>
                  <span className="w-4 text-center tabular-nums">
                    {counts[item.name] ?? 0}
                  </span>
                  <button
                    disabled={item.left === 0}
                    className="hover:bg-crust-200 size-9 rounded-full disabled:opacity-30"
                    onClick={() =>
                      setCounts({
                        ...counts,
                        [item.name]: (counts[item.name] ?? 0) + 1,
                      })
                    }
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <aside className="bg-crust-100 flex h-fit flex-col gap-6 rounded-3xl p-8">
          <h2 className="font-display text-2xl">Pickup</h2>
          <div className="flex flex-col gap-2">
            {SLOTS.map((item) => (
              <button
                key={item}
                onClick={() => setSlot(item)}
                className={`rounded-xl px-4 py-3 text-left text-sm ${item === slot ? "bg-crust-900 text-crust-50" : "bg-crust-50"}`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-lg font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{total.toFixed(2)} €</span>
          </div>
          <Button wide>Send the order</Button>
        </aside>
      </main>
    </div>
  );
}
