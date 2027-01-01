import { useState } from "react";

const days = [
  ["Thu", "3"],
  ["Fri", "4"],
  ["Sat", "5"],
  ["Sun", "6"],
];

export function Days() {
  const [picked, setPicked] = useState("Sat");
  return (
    <div className="grid grid-cols-4 gap-2">
      {days.map(([day, date]) => (
        <button
          key={day}
          type="button"
          aria-pressed={day === picked}
          onClick={() => setPicked(day!)}
          className={`h-12 rounded-(--corner) text-lg font-semibold transition-colors duration-150 ${day === picked ? "bg-(--juice)" : "bg-(--pale) hover:bg-(--juice)/40"}`}
        >
          {day} {date}
        </button>
      ))}
    </div>
  );
}
