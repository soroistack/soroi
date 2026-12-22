import { Button, NavBar } from "../components";

const BREADS = [
  ["Kalda rye", "4.80", 1],
  ["Spelt country", "5.20", 0],
  ["Rhubarb bun", "2.90", 4],
] as const;

export default function OrderPhone() {
  return (
    <div className="flex h-[844px] flex-col">
      <NavBar compact />
      <main className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 pt-2">
        <h1 className="font-display text-3xl">Pre-order for Wednesday</h1>
        <ul className="divide-crust-200 flex flex-col divide-y">
          {BREADS.map(([name, price, count]) => (
            <li key={name} className="flex items-center gap-4 py-4">
              <div className="bg-crust-200 size-12 rounded-lg" />
              <div className="flex flex-1 flex-col">
                <span className="font-display text-lg">{name}</span>
                <span className="text-crust-700 text-sm tabular-nums">
                  {price} €
                </span>
              </div>
              <span className="bg-crust-100 grid size-9 place-items-center rounded-full font-semibold tabular-nums">
                {count}
              </span>
            </li>
          ))}
        </ul>
      </main>
      <footer className="bg-crust-100 flex flex-col gap-3 px-6 pt-4 pb-8">
        <div className="flex justify-between font-semibold">
          <span>5 items, pickup 7:30</span>
          <span className="tabular-nums">16.40 €</span>
        </div>
        <Button wide>Send the order</Button>
      </footer>
    </div>
  );
}
