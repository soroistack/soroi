import { Apple } from "./Apple";

const apples = [
  ["left-[3%] bottom-[56%] w-[30%] -rotate-12", "var(--apple)"],
  ["left-[34%] bottom-[60%] w-[32%] rotate-6", "var(--green)"],
  ["right-[3%] bottom-[56%] w-[30%] rotate-12", "var(--apple)"],
  ["left-[19%] bottom-[78%] w-[29%] rotate-3", "var(--apple)"],
  ["right-[20%] bottom-[80%] w-[28%] -rotate-12", "var(--green)"],
] as const;

export function Crate({ className }: { className?: string }) {
  return (
    <div className={`aspect-square ${className}`}>
      {apples.map(([place, color]) => (
        <Apple key={place} color={color} className={`absolute ${place}`} />
      ))}
      <div className="absolute inset-x-0 bottom-0 flex h-3/5 flex-col justify-between">
        <span className="h-[29%] rounded-md bg-(--wood)" />
        <span className="grid h-[29%] place-items-center rounded-md bg-(--wood)">
          <span className="text-2xl font-semibold tracking-tight text-(--leaf)">
            Tamme talu
          </span>
        </span>
        <span className="h-[29%] rounded-md bg-(--wood)" />
        <span className="absolute inset-y-0 left-[5%] w-[7%] rounded-sm bg-(--leaf)" />
        <span className="absolute inset-y-0 right-[5%] w-[7%] rounded-sm bg-(--leaf)" />
      </div>
    </div>
  );
}
