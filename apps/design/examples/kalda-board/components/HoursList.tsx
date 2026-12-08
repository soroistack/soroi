const HOURS = [
  ["Tue to Fri", "8:00 to 18:00"],
  ["Saturday", "Market stall, Balti jaam, 9:00 until sold out"],
  ["Sunday", "9:00 to 14:00"],
  ["Monday", "Closed, we bake for Tuesday"],
];

export function HoursList() {
  return (
    <dl className="divide-crust-200 flex flex-col divide-y text-sm">
      {HOURS.map(([day, time]) => (
        <div key={day} className="flex justify-between gap-6 py-3">
          <dt className="font-semibold">{day}</dt>
          <dd className="text-crust-700 text-right">{time}</dd>
        </div>
      ))}
    </dl>
  );
}
